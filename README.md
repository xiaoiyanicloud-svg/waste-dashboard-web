# 浪费统计看板 · 百事（v2.0.0 模块化 Web 应用）

基于《浪费统计看板设计 1.pptx》三页原型开发的百事食品赛博科技风前端看板（React 19 + TypeScript + Vite 8 标准工程，完整保留 3 页 29 项原子功能、百事官方 2025 Logo、3D 数字孪生与全口径勾稽逻辑）。

## 核心特性

- **模块化工程架构**：按 `app/`、`pages/`、`components/`、`charts/`、`scene/`、`services/`、`mocks/`、`config/`、`types/`、`utils/`、`styles/`、`assets/` 分层解耦，支持本地 HMR 开发、内容哈希构建、`version.json` 版本追踪、Nginx/IIS 部署与平滑回滚。
- **模拟与真实接口严格隔离**：模拟账本独立位于 `src/mocks/`，通过动态 `import()` 拆分为异步 chunk；切换 `mode: "http"` 后浏览器不会请求模拟数据 chunk，也绝不回退演示数据。同时在 `src/services/adapters.ts` 预留数据库（经后端 BFF）、Excel 导入与 MES / 生产系统扩展协议。
- **智慧固废 3D 决策中枢**（`src/scene/`）：零依赖 HiDPI HTML5 `<canvas>` 3D 渲染引擎，已由原单文件拆解为 6 个高内聚模块（`types` / `math` / `model` / `primitives` / `renderer` / `TwinCore`），支持 **`全域孪生`**、**`价值博弈`**、**`12类废料`** 三模式（已移除 `AI 诊断`）、拖曳旋转、缩放、锁定聚焦、键盘操控与 `prefers-reduced-motion`。
- **视觉与品牌保持零变更**：钛黑钴蓝赛博科技主题、3×3 `solid-grid` 布局、标题 `浪费统计看板 · 百事`、本地内嵌官方 2025 `PEP_BIG.svg` 矢量 Logo 与 favicon，覆盖 `320px` ~ `2560px` 全视口自适应。
- **全口径闭合模拟账本**（`sample-v2-reconciled`）：默认窗口 `2026-11-16 ~ 2026-12-15`（MTD `12/01 ~ 12/15`），全厂 30 天 `9,176.6 kg` 严格勾稽闭合（付费 `4,666.6` + 回收 `4,510.0`、`PCS0 + STAX-1 = 全厂`、`TOP3` 对应真实排行前 3、瀑布图分项 = 总计且 `ALL` 为三班加权平均）。

## 交付文件与入口

- **生产静态产物**：运行 `npm run build` 生成 `dist/`（部署配置见 `deploy/nginx.conf`、`deploy/web.config`）。
- **离线备用演示版**：从 [GitHub Releases v2.0.0](https://github.com/xiaoiyanicloud-svg/waste-dashboard-web/releases/tag/v2.0.0) 下载 `pepsico-waste-dashboard-v2.0.0-offline.html`（或本地运行 `npm run build:offline` 生成 `浪费统计看板-百事.html`，双击即用，零外部请求）。
- **升级前原版快照**：从 [GitHub Releases v2.0.0](https://github.com/xiaoiyanicloud-svg/waste-dashboard-web/releases/tag/v2.0.0) 下载 `pepsico-waste-dashboard-v1-legacy.html`。
- **验收报告**：从 [GitHub Releases v2.0.0](https://github.com/xiaoiyanicloud-svg/waste-dashboard-web/releases/tag/v2.0.0) 下载 `pepsico-waste-dashboard-v2.0.0-acceptance-report.html`（含双浏览器兼容性、性能指标、静态资源体积、对比度与实机截图）。

## 文档索引

- [部署与安全配置](docs/DEPLOY.md)（Nginx / IIS、缓存、CSP、健康检查、发布与回滚）
- [环境配置说明](docs/ENVIRONMENT.md)（`.env.*` 与 `config.js` 分层优先级）
- [维护与升级指南](docs/MAINTENANCE.md)（目录职责、新增指标流程、常见排错）
- [数据源接入指南](docs/DATA_INTEGRATION.md)（工厂数据库、Excel 台账、MES/生产系统）
- [HTTP 接口说明](docs/API.md) | [OpenAPI 3.1 草案](docs/openapi.json) | [示例响应](docs/examples/) | [29 项逐项对照](docs/SCOPE.md)

## 本地开发与全量验收

要求 Node.js `>= 22.18.0`。

```sh
npm ci --ignore-scripts
npm run dev           # 启动 Vite 本地热更新开发服务器
npm run check         # TypeScript 严格类型检查
npm test              # 20 项契约、口稽、配置、适配器与 3D 纯模型单测
npm run contract      # 生成 OpenAPI 3.1 草案、示例 JSON 与第三方许可声明
npm run build         # 类型检查 + Vite 生产构建（输出 dist/ 与 version.json）
npm run build:offline # 生成离线备用单文件 浪费统计看板-百事.html
npm run test:browser  # Chrome + Edge 全量功能、容错、性能、mock 隔离与 132 组布局回归
npm run report        # 更新 验收报告-百事.html
npm run preview       # 以生产响应头与 /healthz 预览 dist/
```

## 数据边界

内置示例数据为全口径自洽的模拟演示账本，**严禁用于生产、绩效、财务或环保结算**。真实工厂接口、SSO 策略、业务命名/映射与品牌终审须在生产上线前由百事相关团队确认。

第三方开源许可见 [THIRD-PARTY-NOTICES.txt](docs/THIRD-PARTY-NOTICES.txt)。
