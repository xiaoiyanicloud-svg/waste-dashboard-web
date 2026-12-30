# 维护与升级指南

本指南说明 `frontend-cyber` v2.0.0 模块化工程的目录职责、常见修改路径、版本发布与故障排查方法。

## 1. 目录职责地图

```text
frontend-cyber/
├── index.html                  # HTML 入口（Vite 模块入口 /src/main.tsx）
├── vite.config.ts              # Vite 8 构建、dev 代理、version.json 插件
├── tsconfig.json               # 严格 TypeScript 配置
├── public/config.js            # 现场运行时配置模板（发布为 dist/config.js）
├── deploy/
│   ├── nginx.conf              # Nginx 生产参考配置
│   └── web.config              # IIS 生产参考配置
├── legacy/
│   └── 浪费统计看板-百事-legacy.html  # 升级前单文件快照（只读归档）
├── src/
│   ├── main.tsx                # 启动入口、配置解析与全局错误边界
│   ├── vite-env.d.ts           # Vite 类型声明与 Window 全局配置类型
│   ├── app/                    # 顶层外壳（App / Brand / ErrorBoundary / Loading）
│   ├── pages/                  # 三个业务页面（SolidPage / LinePage / ScrapPage）
│   ├── components/             # 通用业务组件（Panel / MetricCard / Filters / Legend / TopTable / BoardContext）
│   ├── charts/                 # 可视化组件（LineBarChart / Donut / ProcessBars / RankingBars / Bridge / geometry）
│   ├── scene/                  # 智慧固废 3D 决策中枢（types / math / model / primitives / renderer / TwinCore）
│   ├── services/               # 契约校验（contract）、HTTP 客户端（httpClient）、扩展注册表（adapters）、入口工厂（index）
│   ├── mocks/                  # 独立模拟数据（sampleData / mockSource，动态 import 拆分 chunk）
│   ├── config/                 # 分层配置解析与 Zod 校验（appConfig）
│   ├── types/                  # 公共领域类型与常量（waste）
│   ├── utils/                  # 路由编码与数字/时间格式化（route / format）
│   ├── styles/                 # 样式分层（theme / shell / panels / responsive）
│   └── assets/                 # 本地内嵌静态资产（pepsico-logo）
├── tools/
│   ├── contract.mjs            # 生成 docs/openapi.json、示例 JSON 与第三方许可声明
│   ├── build-offline.mjs       # 生成双击可用的离线备用单文件 浪费统计看板-百事.html
│   ├── preview.mjs             # 本地安全预览服务（含 CSP / 缓存头 / /healthz）
│   └── report.mjs              # 生成 验收报告-百事.html
└── tests/
    ├── data.test.mjs           # 20 项契约、口稽、配置、适配器与 3D 纯模型单测
    ├── browser.mjs             # Chrome + Edge 全量回归（功能/容错/CSP/a11y/性能/mock 隔离/132 布局）
    ├── layout.mjs              # 视口布局巡检脚本
    └── contrast.mjs            # 像素背景对比度补查脚本
```

## 2. 常见维护场景

- **调整接口字段或新增业务指标**：
  1. 在 `src/services/contract.ts` 定义/更新 Zod Schema（保持 29 项基线或经业务评审变更）。
  2. 同步更新 `src/mocks/sampleData.ts`（确保闭合勾稽不变）与对应页面（`src/pages/`）。
  3. 运行 `npm run contract` 自动刷新 `docs/openapi.json`、`docs/examples/*.json` 与 `docs/THIRD-PARTY-NOTICES.txt`。
  4. 增补 `tests/data.test.mjs` 单测。
- **修改 3D 场景与交互**：
  - 数据聚合与口稽计算：`src/scene/model.ts`（纯函数，可直接单测）。
  - 投影与常量：`src/scene/math.ts`。
  - 几何绘制原语与帧渲染：`src/scene/primitives.ts`、`src/scene/renderer.ts`。
  - React 状态、指针/键盘交互与 UI 浮层：`src/scene/TwinCore.tsx`。
- **调整视觉主题 / 响应式**：
  - 色彩与外壳：`src/styles/shell.css`。
  - 卡片与图表排版：`src/styles/panels.css`。
  - 短屏与移动端断点：`src/styles/responsive.css`。
- **同步修改百事官方 Logo**：替换 `src/assets/pepsico-logo.ts` 并同步更新 `index.html` 的 `<link rel="icon">`。

## 3. 版本升级与完整回归命令

要求 Node.js `>= 22.18.0`。**不要再手工编辑 `浪费统计看板-百事.html`**，所有变更均须在 `src/` 完成并通过构建生成：

```sh
# 1. 本地开发（HMR 热更新）
npm run dev

# 2. 更新契约（接口模型变动时执行）
npm run contract

# 3. 单元测试与类型检查
npm test
npm run check

# 4. 生产构建 + 离线备用 HTML
npm run build
npm run build:offline

# 5. 安全依赖审计
npm audit --audit-level=low

# 6. Chrome + Edge 双浏览器全量回归与验收报告
npm run test:browser
npm run report

# 7. 本地安全预览 dist/
npm run preview
```

> 升级 `package.json` 的 `version` 后，`npm run build` 会自动更新 `dist/version.json` 与 HTML 的 `<meta name="app-version">`。

## 4. 备用单文件 HTML 说明

- `浪费统计看板-百事.html`：由 `npm run build:offline`（esbuild IIFE 打包）生成，专门用于 `file://` 双击离线演示，规避浏览器对 ES Module `file://` 协议的 CORS 限制。
- `legacy/浪费统计看板-百事-legacy.html`：升级前（v1 单文件模式）原版备份，保留供应急回退比对，请勿修改。

## 5. 常见问题排查

- **Node 直接运行测试报错**：`tests/data.test.mjs` 与 `tools/contract.mjs` 使用 Node 原生 TypeScript 类型剥离运行，被它们直接引用的 `.ts` 文件必须使用相对路径并带 `.ts` 后缀，禁止使用路径别名 `@/`。
- **`vite build` 提示找不到资源**：检查 `index.html` 中不要残留 `./app.css` 或 `./app.js` 引用；样式由 `src/main.tsx` 导入 `./styles/theme.css`。
- **部署后仍是旧版本**：确认 Nginx/IIS 对 `index.html`、`config.js`、`version.json` 设置了 `Cache-Control: no-store`。
- **接口联调报 `数据批次不一致`**：检查所有分流接口返回的 `snapshotId` 与 `asOf` 是否完全一致。
