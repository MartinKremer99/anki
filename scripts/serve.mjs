// Serves builds for testing the way Vercel does: same security headers, same fallback to index.html.
// Usage: node scripts/serve.mjs <folder> <port> [<folder> <port> ...]
import { createReadStream, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).headers.find((h) => h.source === '/(.*)')
const isFile = (path) => { try { return statSync(path).isFile() } catch { return false } }

for (let i = 2; i < process.argv.length; i += 2) {
  const [folder, port] = [process.argv[i], Number(process.argv[i + 1])]
  createServer((request, response) => {
    const wanted = join(folder, normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)))
    if (!isFile(wanted) && extname(wanted)) return response.writeHead(404).end()
    const path = isFile(wanted) ? wanted : join(folder, 'index.html')
    for (const { key, value } of headers) response.setHeader(key, value)
    response.setHeader('Content-Type', TYPES[extname(path)] ?? 'application/octet-stream')
    response.setHeader('Cache-Control', 'no-cache')
    createReadStream(path).pipe(response)
  }).listen(port, 'localhost')
}
