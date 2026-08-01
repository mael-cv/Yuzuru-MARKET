import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { generateKeypair, type Keypair } from './signing'

// Publisher signing keys. Kept out of the served registry (only public keys are
// exposed there). In production these live in a KMS / secret store.

const DATA_DIR = process.env.MARKET_DATA ?? join(process.cwd(), 'data')
const KEYS_FILE = join(DATA_DIR, 'keys.json')

interface KeysFile {
  publishers: Record<string, Keypair>
}

async function loadKeys(): Promise<KeysFile> {
  try {
    return JSON.parse(await fs.readFile(KEYS_FILE, 'utf8')) as KeysFile
  } catch {
    return { publishers: {} }
  }
}

export async function ensurePublisherKey(id: string): Promise<Keypair> {
  const keys = await loadKeys()
  if (!keys.publishers[id]) {
    keys.publishers[id] = generateKeypair()
    await fs.mkdir(DATA_DIR, { recursive: true })
    await fs.writeFile(KEYS_FILE, JSON.stringify(keys, null, 2), 'utf8')
  }
  return keys.publishers[id]
}
