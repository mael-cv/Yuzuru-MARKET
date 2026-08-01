import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { PublicUser } from './auth'
import { ensurePublisherKey } from './keys'
import { packDir } from './pack'
import { addVersion, readRegistry, writeRegistry } from './registry'
import { extractManifestFromTgz } from './unpack'

// Web-published articles are signed by the shared "community" key; the article's
// publisher is the authoring user (registered with the community public key so
// the IDE's signature check still passes).
async function communityKeyForUser(user: PublicUser): Promise<string> {
  const community = await ensurePublisherKey('community')
  const registry = await readRegistry()
  registry.publishers[user.id] = { name: user.name, publicKey: community.publicKey }
  await writeRegistry(registry)
  return community.privateKey
}

export async function publishAgentPreset(
  user: PublicUser,
  input: { id: string; name: string; description?: string; version?: string; preset: unknown; readme?: string },
): Promise<{ id: string; version: string }> {
  const privateKey = await communityKeyForUser(user)
  const version = input.version || '0.1.0'
  const dir = await fs.mkdtemp(join(tmpdir(), 'yuzuru-pub-'))
  try {
    await fs.writeFile(join(dir, 'agent.json'), JSON.stringify(input.preset, null, 2))
    const bundle = await packDir(dir)
    await addVersion({
      article: {
        id: input.id,
        type: 'agent',
        name: input.name,
        publisher: user.id,
        description: input.description,
        tags: ['community'],
      },
      version,
      engine: '>=0.1.0',
      bundle,
      privateKey,
      readme: input.readme,
    })
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
  return { id: input.id, version }
}

export async function publishExtensionBundle(
  user: PublicUser,
  bytes: Buffer,
): Promise<{ id: string; version: string }> {
  const manifest = await extractManifestFromTgz(bytes)
  const privateKey = await communityKeyForUser(user)
  await addVersion({
    article: {
      id: manifest.id,
      type: 'extension',
      name: manifest.name,
      publisher: user.id,
      description: manifest.description,
      tags: ['community'],
    },
    version: manifest.version,
    engine: manifest.engines?.yuzuru ?? '>=0.1.0',
    bundle: bytes,
    privateKey,
    permissions: manifest.permissions ?? [],
    readme: manifest.readme,
  })
  return { id: manifest.id, version: manifest.version }
}
