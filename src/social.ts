import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { lock } from 'proper-lockfile'

// Ratings (1-5, one per user) and comments per article. Stored in data/social.json.

const DATA_DIR = process.env.MARKET_DATA ?? join(process.cwd(), 'data')
const SOCIAL_FILE = join(DATA_DIR, 'social.json')

interface Comment {
  userId: string
  name: string
  text: string
  at: string
}

interface ArticleSocial {
  ratings: Record<string, number>
  comments: Comment[]
}

type SocialData = Record<string, ArticleSocial>

async function load(): Promise<SocialData> {
  try {
    return JSON.parse(await fs.readFile(SOCIAL_FILE, 'utf8')) as SocialData
  } catch {
    return {}
  }
}

async function save(data: SocialData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true })
  await fs.writeFile(SOCIAL_FILE, JSON.stringify(data, null, 2), 'utf8')
}

function entry(data: SocialData, articleId: string): ArticleSocial {
  if (!data[articleId]) data[articleId] = { ratings: {}, comments: [] }
  return data[articleId]
}

export async function getSocial(
  articleId: string,
): Promise<{ average: number; count: number; comments: Comment[] }> {
  const data = await load()
  const item = data[articleId] ?? { ratings: {}, comments: [] }
  const values = Object.values(item.ratings)
  const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
  return { average: Math.round(average * 10) / 10, count: values.length, comments: item.comments }
}

export async function setRating(articleId: string, userId: string, value: number): Promise<void> {
  if (value < 1 || value > 5) throw new Error('rating must be 1-5')
  await fs.mkdir(DATA_DIR, { recursive: true })
  try { await fs.access(SOCIAL_FILE) } catch { await save({}) }
  const release = await lock(SOCIAL_FILE, { retries: 5, realpath: false }).catch(() => null)
  try {
    const data = await load()
    entry(data, articleId).ratings[userId] = Math.round(value)
    await save(data)
  } finally {
    if (release) await release()
  }
}

export async function addComment(
  articleId: string,
  userId: string,
  name: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('empty comment')
  await fs.mkdir(DATA_DIR, { recursive: true })
  try { await fs.access(SOCIAL_FILE) } catch { await save({}) }
  const release = await lock(SOCIAL_FILE, { retries: 5, realpath: false }).catch(() => null)
  try {
    const data = await load()
    entry(data, articleId).comments.push({
      userId,
      name,
      text: trimmed.slice(0, 2000),
      at: new Date().toISOString(),
    })
    await save(data)
  } finally {
    if (release) await release()
  }
}
