# 环境配置说明

本项目采用“**构建期环境变量 + 运行时配置**”分层机制，由 `src/config/appConfig.ts` 统一解析并通过 Zod 严格校验。

## 1. 优先级（从高到低）

1. **运行时配置**：`window.WASTE_DASHBOARD_CONFIG`（来自部署目录 `config.js`，运维可原位修改，**无需重新构建**）。
2. **构建期环境变量**：`.env.*` 中的 `VITE_*` 变量（在 `npm run dev` 或 `npm run build` 时注入）。
3. **安全默认值**：`mode: "mock"`、`apiBase: "/api/waste/v1"`、`timeoutMs: 12000`、`fieldRoutes: {}`（不主动连接任何真实生产服务）。

> **重要**：只要显式定义了 `window.WASTE_DASHBOARD_CONFIG`（即使字段非法），系统也会原样交给 Zod 严格校验并直接展示错误页面，**绝不静默降级为模拟数据**。

## 2. 模板文件

| 文件 | 是否入库 | 用途 |
| --- | --- | --- |
| `.env.example` | 是 | 全部可用变量说明模板 |
| `.env.development` | 是 | 本地 `npm run dev` 默认配置（`mock` 模式） |
| `.env.production` | 是 | 生产构建默认配置模板（默认安全值，推荐配合 `dist/config.js` 控制现场模式） |
| `.env.local` / `.env.*.local` | **否** | 本机私有覆盖（已被 `.gitignore` 忽略，禁止提交） |
| `public/config.js` | 是 | 随 `dist/config.js` 发布，现场运维可原位修改 |

## 3. 变量清单

| 变量名 | 示例值 | 生效阶段 | 说明 |
| --- | --- | --- | --- |
| `VITE_DATA_MODE` | `mock` / `http` | 构建/开发 | 未提供 `window.WASTE_DASHBOARD_CONFIG` 时生效 |
| `VITE_API_BASE` | `/api/waste/v1` | 构建/开发 | API 根路径（站内绝对路径或完整 HTTP(S) URL，禁止带 `?`、`#`、`..`） |
| `VITE_API_TIMEOUT_MS` | `12000` | 构建/开发 | 请求超时时间（毫秒，`1000` ~ `90000` 整数） |
| `VITE_API_PROXY_TARGET` | `https://waste-api.internal` | 仅本地 dev | 在 `npm run dev` 时自动开启 `/api/waste/v1` 开发代理（不会写入生产产物） |

## 4. `config.js` 运行时字段

```js
window.WASTE_DASHBOARD_CONFIG = {
  mode: "http",            // "mock" | "http"
  apiBase: "/api/waste/v1",
  timeoutMs: 12000,
  fieldRoutes: {           // 可选：单字段独立接口路由
    // "line.totalWaste": "/metrics/line/total"
  }
};
```

## 5. 安全红线

- **严禁**在 `.env*` 或 `config.js` 中放入数据库密码、API 密钥、Token、私钥或内网敏感凭据。
- 所有 `VITE_*` 变量均会被打包进浏览器可见的 JS 资源中。
- 正式联调与生产环境统一通过同源会话 Cookie / 反向代理网关鉴权。
