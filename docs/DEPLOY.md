# 静态部署与安全配置说明

本说明面向 `npm run build` 生成的 `dist/` 生产静态产物（Vite 8 模块化构建，v2.0.0）。根目录 `浪费统计看板-百事.html` 与 `legacy/浪费统计看板-百事-legacy.html` 仅为离线模拟演示备用文件，严禁用于生产环境。

## 1. 部署产物与缓存策略

`npm run build` 会在 `dist/` 生成：

| 文件 | 用途 | 建议 `Cache-Control` |
| --- | --- | --- |
| `index.html` | 入口页面（含 `<meta name="app-version">` 与带哈希资源引用） | `no-store` |
| `config.js` | 运行时接口配置（运维可原位修改，无需重建） | `no-store` |
| `version.json` | 构建版本元数据（`version`、`gitCommit`、`buildTime`、`bundler`） | `no-store` |
| `assets/index-<hash>.js` / `assets/index-<hash>.css` | 带内容哈希的主应用静态资源 | `public, max-age=31536000, immutable` |
| `assets/mockSource-<hash>.js` | 模拟账本按需异步 chunk（`http` 模式下不会被请求） | `public, max-age=31536000, immutable` |
| `THIRD-PARTY-NOTICES.txt` | 第三方开源许可声明 | `public, max-age=86400` |

> **安全说明**：生产环境如无需在同站点提供演示切换能力，可在发布流水线中仅保留或通过网关规则限制 `mockSource-*.js`；默认情况下，当 `config.js` 设为 `mode: "http"` 时浏览器不会下载该 chunk，且不会发生任何演示数据回退。

## 2. 最小安全响应头

推荐通过反向代理将前端与后端 API 挂载在同一域名下（`/api/waste/v1/`），至少下发以下响应头：

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: no-referrer`
- `Content-Security-Policy`:
  ```text
  default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; form-action 'none'
  ```

> **说明**：`style-src` 保留 `'unsafe-inline'` 是因为 React 通过内联 `style` 属性动态绘制条形宽度、瀑布图高度及提示框坐标；脚本严格禁用 `'unsafe-inline'` 与 `'unsafe-eval'`（Zod 已启用 `jitless` 模式）。若接口为独立 HTTPS 域名，须将 `connect-src` 精确收窄为目标 API 源地址，不得使用通配符 `https:`，并同步核对网关 CORS 与认证方式（客户端默认 `credentials: 'same-origin'`）。

## 3. Nginx / IIS 现成配置

仓库已在 `deploy/` 目录提供开箱即用的生产模板：

- Nginx：[deploy/nginx.conf](../deploy/nginx.conf)（已包含 Gzip、`/healthz` 健康检查、`index.html`/`config.js`/`version.json` 禁用缓存、`/assets/` 长效强缓存、严格 CSP 及 `/api/waste/v1/` 反向代理注释块）。
- IIS：[deploy/web.config](../deploy/web.config)（同等级响应头与缓存规则）。

快速校验 Nginx 配置并平滑重载：

```sh
nginx -t && nginx -s reload
```

## 4. 发布、版本校验与回滚流程

1. **构建与产物校验**：
   ```sh
   npm ci --ignore-scripts
   npm test
   npm run contract
   npm run build
   ```
   确认 `dist/version.json` 中 `version` 与 `gitCommit` 符合本次发布单。
2. **原子切换发布**：将 `dist/` 发布到带版本号的目录（例如 `/var/www/waste-dashboard/releases/2.0.0/`），保留当前运行的 `config.js`（避免覆盖现场接口配置），再切换软链接 `/var/www/waste-dashboard/current` 并重载（或保留静态服务指向 `current`）。
3. **上线探活**：
   - `GET /healthz` 返回 `200`；
   - `GET /version.json` 返回 `200` 且 `Cache-Control: no-store`，版本号一致；
   - 页面 `<meta name="app-version">` 与 `version.json` 一致；
   - 浏览器 DevTools Network 面板确认在 `http` 模式下未请求任何 `mockSource-*.js` chunk，且无 CSP 违规报错。
4. **快速回滚**：将软链接切回上一版本目录即可（因静态资源带内容哈希，新旧版本可安全共存且不会互相覆盖缓存）。

## 5. 终端、构建与运维注意事项

- **浏览器最低版本**：构建目标为 `Chrome >= 106`、`Edge >= 106`、`Safari >= 16`。上线前须核对车间工控机与看板终端的浏览器版本。
- **内网无外网构建**：生产服务器不需要 Node.js 或 `node_modules`，只需托管 `dist/`；如需在内网 CI 重建，请在内部 npm 仓库缓存 `package-lock.json` 对应依赖（Node.js `>= 22.18.0`）。
- **SSO 与故障排查**：接口请求使用 `redirect: 'manual'`，不跟随 `3xx` 跳转；前端已区分 `401`（登录过期/未登录）、`403`（无权限）与 `3xx`（会话跳转），并安全展示网关返回的 `X-Request-Id`、`X-Trace-Id` 或 `X-Correlation-Id`。
- **时区口径**：顶栏 `asOf` 固定按 `Asia/Shanghai` 格式化并标注`（北京时间）`；海外厂区部署时需在 `src/utils/format.ts` 中调整时区。
- **长期挂屏**：`/options` 在单个页面会话内只拉取一次；如 24 小时挂屏不刷新，跨年或新增检测项后须刷新页面。
- **品牌资产合规**：当前内嵌 Wikimedia 公开的百事 2025 官方矢量标识（`PEP_BIG.svg`）；正式上线前建议由百事品牌团队确认使用规范与留白。
