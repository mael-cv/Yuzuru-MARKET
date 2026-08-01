import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ensurePublisherKey } from './keys'
import { packDir } from './pack'
import { addVersion, readRegistry, writeRegistry } from './registry'

// Populate the registry with a sample extension (from the IDE examples) and a
// sample agent preset, both signed by the "yuzuru" publisher.
async function seed(): Promise<void> {
  const publisherId = 'yuzuru'
  const keypair = await ensurePublisherKey(publisherId)

  const registry = await readRegistry()
  registry.publishers[publisherId] = { name: 'Yuzuru', publicKey: keypair.publicKey }
  await writeRegistry(registry)

  // 1) Extension from the IDE example folder.
  const extDir = join(process.cwd(), '..', 'Yuzuru-IDE', 'examples', 'extensions', 'hello-tools')
  const extManifest = JSON.parse(
    await fs.readFile(join(extDir, 'yuzuru.extension.json'), 'utf8'),
  ) as { permissions?: string[] }
  const extBundle = await packDir(extDir)
  await addVersion({
    article: {
      id: 'hello-tools',
      type: 'extension',
      name: 'Hello Tools',
      publisher: publisherId,
      description: 'Sample extension: reverse_text + count_file_lines.',
      tags: ['tools', 'sample'],
    },
    version: '0.1.0',
    engine: '>=0.1.0',
    bundle: extBundle,
    privateKey: keypair.privateKey,
    permissions: extManifest.permissions ?? [],
  })

  // 2) Agent preset (bundle contains agent.json).
  const agentPreset = {
    name: 'Code Reviewer',
    description: 'Reviews the current changes and suggests fixes.',
    providerId: 'echo',
    model: 'echo-1',
    systemPrompt: 'You are a meticulous senior code reviewer.',
    framing: 'Only read files; never modify them.',
    outputFormat: 'A bulleted list of findings, most important first.',
    tools: ['read_file', 'list_dir', 'search', 'git_status', 'git_diff'],
    trigger: 'manual',
    enabled: true,
    color: '#34d399',
  }
  const tmp = await fs.mkdtemp(join(tmpdir(), 'yuzuru-agent-'))
  await fs.writeFile(join(tmp, 'agent.json'), JSON.stringify(agentPreset, null, 2))
  const agentBundle = await packDir(tmp)
  await addVersion({
    article: {
      id: 'code-reviewer',
      type: 'agent',
      name: 'Code Reviewer',
      publisher: publisherId,
      description: 'A read-only review agent preset.',
      tags: ['agent', 'review'],
    },
    version: '0.1.0',
    engine: '>=0.1.0',
    bundle: agentBundle,
    privateKey: keypair.privateKey,
  })

  console.log('Seeded: hello-tools (extension) + code-reviewer (agent).')
}

seed().catch((err) => {
  console.error(err)
  process.exit(1)
})
