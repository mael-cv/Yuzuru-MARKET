import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { sha256Hex, signBytes } from './signing'
import { lock } from 'proper-lockfile'

// File-backed registry (JSON metadata + bundle files). Swap for Postgres +
// object storage in production; the API surface stays the same.

export interface PublisherRecord {
  name: string
  publicKey: string
}

export interface VersionRecord {
  version: string
  bundle: string
  checksum: string
  signature: string
  engine: string
  publishedAt: string
  /** For extensions: the permissions declared in the manifest (for pre-install consent). */
  permissions?: string[]
}

export interface ArticleRecord {
  id: string
  type: 'extension' | 'agent'
  name: string
  publisher: string
  description?: string
  tags: string[]
  downloads?: number
  readme?: string
  versions: VersionRecord[]
}

export interface RegistryData {
  publishers: Record<string, PublisherRecord>
  articles: ArticleRecord[]
}

const DATA_DIR = process.env.MARKET_DATA ?? join(process.cwd(), 'data')
const REGISTRY_FILE = join(DATA_DIR, 'registry.json')
const BUNDLES_DIR = join(DATA_DIR, 'bundles')

export const bundlesDir = BUNDLES_DIR

export async function readRegistry(): Promise<RegistryData> {
  try {
    return JSON.parse(await fs.readFile(REGISTRY_FILE, 'utf8')) as RegistryData
  } catch {
    return { publishers: {}, articles: [] }
  }
}

export async function writeRegistry(data: RegistryData): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true })
  await fs.writeFile(REGISTRY_FILE, JSON.stringify(data, null, 2), 'utf8')
}

export function latestVersion(article: ArticleRecord): VersionRecord | undefined {
  return [...article.versions].sort((a, b) => (a.version < b.version ? 1 : -1))[0]
}

/** Store a bundle, sign it with the publisher key, and record the version. */
export async function addVersion(input: {
  article: Omit<ArticleRecord, 'versions'>
  version: string
  engine: string
  bundle: Buffer
  privateKey: string
  permissions?: string[]
  readme?: string
}): Promise<void> {
  await fs.mkdir(BUNDLES_DIR, { recursive: true })
  const filename = `${input.article.id}-${input.version}.tgz`
  await fs.writeFile(join(BUNDLES_DIR, filename), input.bundle)
  try { await fs.access(REGISTRY_FILE) } catch { await writeRegistry({ publishers: {}, articles: [] }) }
  const release = await lock(REGISTRY_FILE, { retries: 5, realpath: false }).catch(() => null)
  
  try {
    const registry = await readRegistry()
    let article = registry.articles.find((a) => a.id === input.article.id)
    if (!article) {
      article = { ...input.article, versions: [], downloads: 0 }
      registry.articles.push(article)
    } else {
      Object.assign(article, input.article)
      if (article.downloads === undefined) article.downloads = 0
    }
    if (input.readme !== undefined) article.readme = input.readme
    article.versions = article.versions.filter((v) => v.version !== input.version)
    article.versions.push({
      version: input.version,
      bundle: filename,
      checksum: sha256Hex(input.bundle),
      signature: signBytes(input.privateKey, input.bundle),
      engine: input.engine,
      publishedAt: new Date().toISOString(),
      permissions: input.permissions,
    })
    await writeRegistry(registry)
  } finally {
    if (release) await release()
  }
}
