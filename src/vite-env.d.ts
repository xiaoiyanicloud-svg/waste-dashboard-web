/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_DATA_MODE?: 'mock' | 'http'
  readonly VITE_API_BASE?: string
  readonly VITE_API_TIMEOUT_MS?: string
  readonly VITE_API_PROXY_TARGET?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface Window {
  WASTE_DASHBOARD_CONFIG?: unknown
}
