import { create as tarCreate } from 'tar'

/** Pack a directory's contents into a gzipped tar buffer. */
export function packDir(dir: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    const stream = tarCreate({ gzip: true, cwd: dir, portable: true }, [
      '.',
    ]) as unknown as NodeJS.ReadableStream
    stream.on('data', (chunk: Buffer) => chunks.push(chunk))
    stream.on('end', () => resolve(Buffer.concat(chunks)))
    stream.on('error', reject)
  })
}
