import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'

const mimes = { html: 'text/html', js: 'text/javascript', css: 'text/css', txt: 'text/plain', json: 'application/json' }
const allowed = /^(index\.html|config\.js|version\.json|THIRD-PARTY-NOTICES\.txt|assets\/[A-Za-z0-9._-]+\.(?:js|css))$/
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http://localhost:* http://127.0.0.1:*; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'"

export async function serve(port = 4173) {
  const server = createServer(async (req, res) => {
    const path = (req.url ?? '/').split('?')[0]
    if (!['HEAD', 'GET'].includes(req.method ?? '')) { res.writeHead(405).end(); return }
    if (path === '/healthz') {
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      })
      res.end(req.method === 'HEAD' ? undefined : 'ok\n')
      return
    }
    const file = path === '/' ? 'index.html' : path.slice(1)
    if (!allowed.test(file) || file.includes('..')) { res.writeHead(404).end(); return }
    const immutable = /^assets\/[A-Za-z0-9._-]+\.(?:js|css)$/.test(file)
    try {
      const body = await readFile(fileURLToPath(new URL('../dist/' + file, import.meta.url)))
      const ext = file.split('.').at(-1)
      res.writeHead(200, {
        'Content-Type': (mimes[ext] ?? 'application/octet-stream') + '; charset=utf-8',
        'Content-Length': body.byteLength,
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy': csp
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch {
      res.writeHead(503).end('Build the dashboard first.')
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(port, '127.0.0.1', resolve)
  })
  return { server, url: 'http://127.0.0.1:' + server.address().port + '/' }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { url } = await serve(Number(process.env.PORT || 4173))
  console.log('Preview: ' + url)
}
