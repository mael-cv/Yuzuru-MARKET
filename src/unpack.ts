import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { x as tarExtract } from 'tar'

export interface UploadedManifest {
  id: string
  name: string
  version: string
  description?: string
  engines?: { yuzuru?: string }
  permissions?: string[]
  readme?: string
}

/** Read the extension manifest from an uploaded .tgz bundle. */
export async function extractManifestFromTgz(bytes: Buffer): Promise<UploadedManifest> {
  const dir = await fs.mkdtemp(join(tmpdir(), 'yuzuru-ext-'))
  const tmpFile = join(dir, 'bundle.tgz')
  await fs.writeFile(tmpFile, bytes)
  try {
    await tarExtract({ file: tmpFile, cwd: dir })
    const raw = await fs.readFile(join(dir, 'yuzuru.extension.json'), 'utf8')
    const manifest = JSON.parse(raw) as UploadedManifest
    if (!manifest.id || !manifest.name || !manifest.version) {
      throw new Error('bundle manifest missing id/name/version')
    }
    try {
      manifest.readme = await fs.readFile(join(dir, 'README.md'), 'utf8')
    } catch {}
    return manifest
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}
