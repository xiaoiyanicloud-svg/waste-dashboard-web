import { build } from 'esbuild'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const pkg = JSON.parse(await readFile(resolve('package.json'), 'utf8'))
const tempDir = await mkdtemp(join(tmpdir(), 'waste-offline-'))

try {
  await build({
    entryPoints: ['src/main.tsx'],
    bundle: true,
    format: 'iife',
    target: ['chrome106', 'edge106', 'safari16'],
    outfile: join(tempDir, 'app.js'),
    minify: true,
    sourcemap: false,
    charset: 'utf8',
    jsx: 'automatic',
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env': '{}'
    },
    legalComments: 'eof',
    logLevel: 'info'
  })

  const [rawHtml, js, css, licenses] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile(join(tempDir, 'app.js'), 'utf8'),
    readFile(join(tempDir, 'app.css'), 'utf8'),
    readFile('docs/THIRD-PARTY-NOTICES.txt', 'utf8')
  ])

  const portable = rawHtml
    .replace(
      '<meta name="referrer" content="no-referrer">',
      `<meta name="referrer" content="no-referrer">\n  <meta name="app-version" content="${pkg.version}">`
    )
    .replace('</head>', () => `  <style>${css}</style>\n</head>`)
    .replace('<script src="./config.js"></script>', '<script>window.WASTE_DASHBOARD_CONFIG={mode:"mock"}</script>')
    .replace(
      '<script type="module" src="/src/main.tsx"></script>',
      () => `<script>${js.replace(/<\/script/gi, '<\\/script')}</script>`
    )

  const destination = resolve('浪费统计看板-百事.html')
  await writeFile(destination, portable + '\n<!--\n' + licenses.replaceAll('--', '—') + '\n-->\n', 'utf8')
  console.log(`Offline backup built: ${destination} (${(Buffer.byteLength(portable, 'utf8') / 1024).toFixed(1)} KB)`)
} finally {
  await rm(tempDir, { recursive: true, force: true })
}
