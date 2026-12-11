import './env.js'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { authApi } from './api.js'
import { closeDatabase } from './db.js'

const distributionDirectory = path.resolve(fileURLToPath(new URL('../dist/', import.meta.url)))
const port = Number.parseInt(process.env.PORT || '8080', 10)

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

async function serveStatic(request, response) {
  if (!['GET', 'HEAD'].includes(request.method || 'GET')) {
    response.writeHead(405, { Allow: 'GET, HEAD' })
    response.end('Method not allowed')
    return
  }

  let pathname
  try {
    pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname)
  } catch {
    response.writeHead(400)
    response.end('Bad request')
    return
  }

  if (pathname === '/') pathname = '/visual/index.html'
  else if (pathname.endsWith('/')) pathname += 'index.html'

  const target = path.resolve(distributionDirectory, '.' + pathname)
  if (target !== distributionDirectory && !target.startsWith(distributionDirectory + path.sep)) {
    response.writeHead(403)
    response.end('Forbidden')
    return
  }

  try {
    const info = await stat(target)
    if (!info.isFile()) throw new Error('Not a file')
    const content = await readFile(target)
    const extension = path.extname(target).toLowerCase()

    response.writeHead(200, {
      'Content-Type': contentTypes[extension] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': extension === '.html' ? 'no-store' : 'public, max-age=3600',
    })
    if (request.method === 'HEAD') response.end()
    else response.end(content)
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Not found. Run npm run build to create the production site.')
  }
}

const server = createServer((request, response) => {
  const url = new URL(request.url || '/', 'http://localhost')

  if (url.pathname === '/boardwise' || url.pathname.startsWith('/boardwise/')) {
    url.pathname = url.pathname.slice('/boardwise'.length) || '/'
    request.url = url.pathname + url.search

    if (url.pathname.startsWith('/api/')) {
      return authApi(request, response, () => serveStatic(request, response))
    }
  }

  void serveStatic(request, response)
})

server.listen(port, '0.0.0.0', () => {
  console.log('Boardwise is listening on port ' + port)
})

async function shutdown() {
  server.close(async () => {
    await closeDatabase().catch(() => {})
    process.exit(0)
  })
  setTimeout(() => process.exit(1), 10000).unref()
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
