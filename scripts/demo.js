import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'

const mime = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
const server = createServer(async (req, res) => {
  const path = req.url === '/' ? '/demo/index.html' : req.url
  if (req.url === '/') {
    res.writeHead(302, { Location: path }).end()
    return
  }
  const match = /^\/(?:demo|src)\/[a-z]+\.(js|css|html)$/.exec(path)
  if (!match || req.method !== 'GET') return res.writeHead(404).end()
  try {
    const data = await readFile(new URL('..'+path, import.meta.url))
    res.writeHead(200, { 'Content-Type': mime[match[1]]+'; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(data)
  } catch {
    res.writeHead(404).end()
  }
})
server.listen(49381, '127.0.0.1', () => console.log('Open http://127.0.0.1:49381/'))
