import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import multipart from '@fastify/multipart'
import { loginUser, registerUser, verifyToken, type PublicUser } from './auth'
import { bundlesDir, latestVersion, readRegistry, writeRegistry, type ArticleRecord } from './registry'
import { addComment, getSocial, setRating } from './social'
import { publishAgentPreset, publishExtensionBundle } from './webpublish'

const PORT = Number(process.env.PORT ?? 8787)

function articleSummary(article: ArticleRecord, publisherKey: string | undefined) {
  const latest = latestVersion(article)
  return {
    id: article.id,
    type: article.type,
    name: article.name,
    publisher: article.publisher,
    publisherKey,
    description: article.description,
    tags: article.tags,
    latestVersion: latest?.version ?? null,
    engine: latest?.engine ?? null,
    permissions: latest?.permissions ?? [],
    downloads: article.downloads ?? 0,
    readme: article.readme,
  }
}

async function requireUser(req: FastifyRequest, reply: FastifyReply): Promise<PublicUser | null> {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '')
  const user = await verifyToken(token)
  if (!user) {
    reply.code(401).send({ error: 'unauthorized' })
    return null
  }
  return user
}

const app = Fastify({ logger: false })
await app.register(multipart, { limits: { fileSize: 20_000_000 } })

app.addHook('onSend', async (_req, reply, payload) => {
  reply.header('Access-Control-Allow-Origin', '*')
  return payload
})

// ── Web UI ───────────────────────────────────────────────────────────────────

app.get('/', async (_req, reply) => {
  const html = await fs.readFile(join(process.cwd(), 'public', 'index.html'), 'utf8')
  reply.header('Content-Type', 'text/html; charset=utf-8')
  return reply.send(html)
})

// ── Catalog ──────────────────────────────────────────────────────────────────

app.get('/v1/catalog', async (req) => {
  const { type, q } = req.query as { type?: string; q?: string }
  const registry = await readRegistry()
  let articles = registry.articles
  if (type) articles = articles.filter((a) => a.type === type)
  if (q) {
    const needle = q.toLowerCase()
    articles = articles.filter(
      (a) => a.name.toLowerCase().includes(needle) || a.id.toLowerCase().includes(needle),
    )
  }
  return {
    articles: articles.map((a) => articleSummary(a, registry.publishers[a.publisher]?.publicKey)),
  }
})

app.get('/v1/articles/:id', async (req, reply) => {
  const { id } = req.params as { id: string }
  const registry = await readRegistry()
  const article = registry.articles.find((a) => a.id === id)
  if (!article) return reply.code(404).send({ error: 'not found' })
  return {
    ...articleSummary(article, registry.publishers[article.publisher]?.publicKey),
    versions: article.versions,
  }
})

app.get('/v1/articles/:id/versions/:version/download', async (req, reply) => {
  const { id, version } = req.params as { id: string; version: string }
  const registry = await readRegistry()
  const article = registry.articles.find((a) => a.id === id)
  const record = article?.versions.find((v) => v.version === version)
  if (!article || !record) return reply.code(404).send({ error: 'not found' })

  const bytes = await fs.readFile(join(bundlesDir, record.bundle))
  reply.header('Content-Type', 'application/gzip')
  reply.header('X-Checksum', record.checksum)
  reply.header('X-Signature', record.signature)
  reply.header('X-Publisher-Key', registry.publishers[article.publisher]?.publicKey ?? '')
  
  // Increment downloads
  article.downloads = (article.downloads || 0) + 1
  await writeRegistry(registry)

  return reply.send(bytes)
})

app.get('/v1/updates', async (req) => {
  const { installed } = req.query as { installed?: string }
  const registry = await readRegistry()
  const pairs = (installed ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const at = s.lastIndexOf('@')
      return { id: s.slice(0, at), version: s.slice(at + 1) }
    })
  const updates = pairs.flatMap(({ id, version }) => {
    const article = registry.articles.find((a) => a.id === id)
    const latest = article ? latestVersion(article) : undefined
    return latest && latest.version !== version
      ? [{ id, current: version, latest: latest.version }]
      : []
  })
  return { updates }
})

// ── Accounts ─────────────────────────────────────────────────────────────────

app.post('/v1/auth/register', async (req, reply) => {
  const { email, name, password } = req.body as { email: string; name: string; password: string }
  try {
    return await registerUser(email, name, password)
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

app.post('/v1/auth/login', async (req, reply) => {
  const { email, password } = req.body as { email: string; password: string }
  try {
    return await loginUser(email, password)
  } catch (err) {
    return reply.code(401).send({ error: (err as Error).message })
  }
})

// ── Ratings & comments ───────────────────────────────────────────────────────

app.get('/v1/articles/:id/social', async (req) => {
  const { id } = req.params as { id: string }
  return getSocial(id)
})

app.post('/v1/articles/:id/rating', async (req, reply) => {
  const user = await requireUser(req, reply)
  if (!user) return
  const { id } = req.params as { id: string }
  const { value } = req.body as { value: number }
  try {
    await setRating(id, user.id, Number(value))
    return await getSocial(id)
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

app.post('/v1/articles/:id/comments', async (req, reply) => {
  const user = await requireUser(req, reply)
  if (!user) return
  const { id } = req.params as { id: string }
  const { text } = req.body as { text: string }
  try {
    await addComment(id, user.id, user.name, text)
    return await getSocial(id)
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

// ── Publishing ───────────────────────────────────────────────────────────────

app.post('/v1/publish/agent', async (req, reply) => {
  const user = await requireUser(req, reply)
  if (!user) return
  const body = req.body as {
    id: string
    name: string
    description?: string
    version?: string
    preset: unknown
    readme?: string
  }
  try {
    return await publishAgentPreset(user, body)
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

app.post('/v1/publish/extension', async (req, reply) => {
  const user = await requireUser(req, reply)
  if (!user) return
  const file = await req.file()
  if (!file) return reply.code(400).send({ error: 'no file uploaded' })
  try {
    return await publishExtensionBundle(user, await file.toBuffer())
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

app
  .listen({ port: PORT, host: '0.0.0.0' })
  .then(() => console.log(`YuzuruMarket listening on http://localhost:${PORT}`))
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
