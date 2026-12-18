import { access, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'

const page = new URL('./dist/index.html', import.meta.url)
const port = Number(process.env.PORT ?? 4186)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('PORT must be an integer from 1 to 65535.')
  process.exit(1)
}
try {
  await access(page)
} catch {
  console.error('Missing dist/index.html. Run npm run build first.')
  process.exit(1)
}

const server = createServer(async (req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end()
  }
  if (!['/', '/index.html'].includes(req.url.split('?')[0])) {
    return res.writeHead(404).end()
  }
  try {
    const body = await readFile(page)
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'Cache-Control': 'no-store',
    })
    res.end(req.method === 'HEAD' ? undefined : body)
  } catch {
    res.writeHead(503).end('Preview unavailable. Run npm run build.')
  }
})
server.on('error', error => {
  console.error('Preview failed:', error.message)
  process.exitCode = 1
})
server.listen(port, '127.0.0.1', () => console.log('Simple Knives — http://127.0.0.1:' + port + '/'))
