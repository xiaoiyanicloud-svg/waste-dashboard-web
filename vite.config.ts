import { execSync } from 'node:child_process'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

function readGitCommit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'unknown'
  }
}

function buildMetadataPlugin(version: string, appName: string): Plugin {
  const buildTime = new Date().toISOString()
  const gitCommit = readGitCommit()
  let outDir = 'dist'
  return {
    name: 'waste-dashboard-build-meta',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    transformIndexHtml(html) {
      return html.replace(
        '<meta name="referrer" content="no-referrer">',
        `<meta name="referrer" content="no-referrer">\n  <meta name="app-version" content="${version}">`
      )
    },
    async closeBundle() {
      await mkdir(outDir, { recursive: true })
      const versionInfo = {
        name: appName,
        version,
        buildTime,
        gitCommit,
        bundler: 'vite'
      }
      await writeFile(resolve(outDir, 'version.json'), JSON.stringify(versionInfo, null, 2) + '\n', 'utf8')
      try {
        await copyFile('docs/THIRD-PARTY-NOTICES.txt', resolve(outDir, 'THIRD-PARTY-NOTICES.txt'))
      } catch {
        // Optional when contract script has not been executed yet
      }
    }
  }
}

export default defineConfig(async ({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const pkg = JSON.parse(await readFile(resolve('package.json'), 'utf8')) as { name: string; version: string }
  const proxyTarget = env.VITE_API_PROXY_TARGET?.trim()

  return {
    base: './',
    plugins: [react(), buildMetadataPlugin(pkg.version, pkg.name)],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: false,
      ...(proxyTarget
        ? {
            proxy: {
              '/api/waste/v1': {
                target: proxyTarget,
                changeOrigin: true,
                secure: true
              }
            }
          }
        : {})
    },
    preview: {
      host: '127.0.0.1',
      port: 4173,
      strictPort: true
    },
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      assetsDir: 'assets',
      target: ['chrome106', 'edge106', 'safari16'],
      sourcemap: false,
      reportCompressedSize: true,
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
          codeSplitting: {
            groups: [
              { name: 'vendor-react', test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/, priority: 20 },
              { name: 'vendor-zod', test: /node_modules[\\/]zod[\\/]/, priority: 15 }
            ]
          }
        }
      }
    }
  }
})
