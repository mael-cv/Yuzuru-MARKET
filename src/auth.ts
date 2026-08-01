import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import {
  createHmac,
  randomBytes,
  randomUUID,
  scrypt,
  timingSafeEqual,
} from 'node:crypto'
import { promisify } from 'node:util'
import { lock } from 'proper-lockfile'

const scryptAsync = promisify(scrypt)

// Minimal account system: scrypt-hashed passwords + HMAC-signed bearer tokens.
// Users stored in data/users.json. Swap for a real DB + OAuth in production.

const DATA_DIR = process.env.MARKET_DATA ?? join(process.cwd(), 'data')
const USERS_FILE = join(DATA_DIR, 'users.json')

interface User {
  id: string
  email: string
  name: string
  salt: string
  hash: string
}

interface UsersFile {
  users: User[]
  secret: string
}

export interface PublicUser {
  id: string
  email: string
  name: string
}

async function load(): Promise<UsersFile> {
  try {
    return JSON.parse(await fs.readFile(USERS_FILE, 'utf8')) as UsersFile
  } catch {
    const fresh: UsersFile = { users: [], secret: randomBytes(32).toString('hex') }
    await save(fresh)
    return fresh
  }
}

async function save(data: UsersFile): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true })
  await fs.writeFile(USERS_FILE, JSON.stringify(data, null, 2), 'utf8')
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const buf = await scryptAsync(password, salt, 64) as Buffer
  return buf.toString('hex')
}

function publicOf(user: User): PublicUser {
  return { id: user.id, email: user.email, name: user.name }
}

function signToken(userId: string, secret: string): string {
  const payload = Buffer.from(JSON.stringify({ sub: userId, iat: Date.now() })).toString('base64url')
  const sig = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${sig}`
}

export async function registerUser(
  email: string,
  name: string,
  password: string,
): Promise<{ token: string; user: PublicUser }> {
  if (!email || !name || password.length < 6) throw new Error('invalid registration input')
  
  await fs.mkdir(DATA_DIR, { recursive: true })
  // We make sure the file exists before locking, or lock will fail if file is missing (though we can lock the dir)
  try { await fs.access(USERS_FILE) } catch { await save({ users: [], secret: randomBytes(32).toString('hex') }) }
  const release = await lock(USERS_FILE, { retries: 5, realpath: false }).catch(() => null)
  
  try {
    const data = await load()
    if (data.users.some((u) => u.email === email)) throw new Error('email already registered')
    const salt = randomBytes(16).toString('hex')
    const hash = await hashPassword(password, salt)
    const user: User = { id: randomUUID(), email, name, salt, hash }
    data.users.push(user)
    await save(data)
    return { token: signToken(user.id, data.secret), user: publicOf(user) }
  } finally {
    if (release) await release()
  }
}

export async function loginUser(
  email: string,
  password: string,
): Promise<{ token: string; user: PublicUser }> {
  const data = await load()
  const user = data.users.find((u) => u.email === email)
  if (!user) throw new Error('invalid credentials')
  const candidateHex = await hashPassword(password, user.salt)
  const candidate = Buffer.from(candidateHex, 'hex')
  const stored = Buffer.from(user.hash, 'hex')
  if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) {
    throw new Error('invalid credentials')
  }
  return { token: signToken(user.id, data.secret), user: publicOf(user) }
}

export async function verifyToken(token: string | undefined): Promise<PublicUser | null> {
  if (!token) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig) return null
  const data = await load()
  const expected = createHmac('sha256', data.secret).update(payload).digest('base64url')
  const a = Buffer.from(sig)
  const b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  try {
    const { sub, iat } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub: string; iat: number }
    if (Date.now() - iat > 7 * 24 * 60 * 60 * 1000) return null // 7 days expiration
    const user = data.users.find((u) => u.id === sub)
    return user ? publicOf(user) : null
  } catch {
    return null
  }
}
