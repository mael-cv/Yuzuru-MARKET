import { join } from 'node:path'
import { ensurePublisherKey } from './keys'
import { packDir } from './pack'
import { addVersion } from './registry'

// CLI: pack a folder, sign it with the publisher key, and add a version.
// Usage: npm run publish -- <extension|agent> <id> <name> <dir> [version]
async function main(): Promise<void> {
  const [type, id, name, dir, version = '0.1.0'] = process.argv.slice(2)
  if ((type !== 'extension' && type !== 'agent') || !id || !name || !dir) {
    console.error('Usage: publish <extension|agent> <id> <name> <dir> [version]')
    process.exit(1)
    return
  }

  const keypair = await ensurePublisherKey('yuzuru')
  const dirPath = join(process.cwd(), dir)
  const bundle = await packDir(dirPath)
  
  let readme: string | undefined
  try {
    const { promises: fs } = await import('node:fs')
    readme = await fs.readFile(join(dirPath, 'README.md'), 'utf8')
  } catch {}

  await addVersion({
    article: { id, type, name, publisher: 'yuzuru', tags: [] },
    version,
    engine: '>=0.1.0',
    bundle,
    privateKey: keypair.privateKey,
    readme,
  })
  console.log(`Published ${id}@${version}`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
