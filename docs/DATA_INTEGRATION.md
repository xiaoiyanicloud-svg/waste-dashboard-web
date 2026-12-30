# 后续数据源接入指南（数据库 / Excel / 生产系统）

当前版本为**纯前端工程**，默认使用独立隔离的模拟账本（`src/mocks/`），**未连接任何真实工厂数据库或生产系统**。系统已在 `src/services/adapters.ts` 中预留标准化接入协议（`ADAPTER_REGISTRY` 与 `decodeEnvelopeToSnapshot`）。

## 1. 接入原则

1. **禁止浏览器直连数据库**：SQL Server / Oracle / PostgreSQL / MySQL 凭证与 SQL 查询不得出现在前端代码中，须通过后端 API / BFF 服务输出符合 `docs/openapi.json` 的 JSON 快照。
2. **禁止静默回退演示数据**：在 `http` 模式下，任何接口缺失、超时、401/403/3xx 或字段校验失败都只显示对应空值“—”或错误提示。
3. **单一真相契约**：无论上游是数据库、Excel 还是 MES，所有数据最终均须通过 `src/services/contract.ts` 的 Zod Schema 校验。

## 2. 场景 A：接入工厂数据库（推荐方式）

1. 由后端服务查询工厂数据库 / 数仓视图，按 [接口说明](API.md) 与 [OpenAPI 3.1 草案](openapi.json) 暴露 4 个只读接口：
   - `GET /api/waste/v1/options`
   - `GET /api/waste/v1/solid`
   - `GET /api/waste/v1/line?line=PCS0&period=...&shift=...&inspection=...`
   - `GET /api/waste/v1/scrap?line=PCS0&period=...&shift=...`
2. 响应中提供一致的 `snapshotId` 与带时区 `asOf`（例如 `"2026-12-15T16:00:00+08:00"`），缺失数据显式返回 `null` 或空数组。
3. 修改现场 `dist/config.js`（**无需重新构建前端**）：
   ```js
   window.WASTE_DASHBOARD_CONFIG = {
     mode: "http",
     apiBase: "/api/waste/v1",
     timeoutMs: 12000
   };
   ```
4. 在 Nginx/IIS 中将 `/api/waste/v1/` 反向代理至后端服务，并配置企业 SSO / 会话鉴权。

## 3. 场景 B：接入 Excel 台账

根据厂方安全与审计要求，推荐以下两种路线：

- **路线 1（推荐·入库发布）**：由后台 ETL/上传接口解析 Excel（`.xlsx`/`.csv`），完成列名映射、口径校验、重复检查与留痕后写入数据库，前端无感知地通过 `mode: "http"` 读取。
- **路线 2（前端解析预留）**：如需纯前端预览本地导出的 Excel，可在后续迭代中新增 `src/services/excelAdapter.ts` 实现 `DataSource` 接口：
  1. 将工作表行数据转换为符合 `Envelope` 结构的对象；
  2. 调用 `decodeEnvelopeToSnapshot(page, packet)` 执行与线上一致的 Zod 校验；
  3. 在 `src/services/index.ts` 的 `createSource()` 中增加显式 `excel` 模式（并同样使用动态 `import()` 按需加载 Excel 解析库，避免增大主包体积）。

> **口径注意**：接入 Excel 前必须由业务方冻结“部门1–部门4”归属、`TOP3` 统计窗口、`包装&塑料纸箱箱` 等标准名称以及 `STAX-1/PCS0` 与 `甲/乙/丙` 班次映射。

## 4. 场景 C：接入 MES / ERP / SCADA 生产系统

当不同指标分散在多个上游系统时，前端无需修改源码，可直接在 `config.js` 使用 `fieldRoutes` 按字段分流：

```js
window.WASTE_DASHBOARD_CONFIG = {
  mode: "http",
  apiBase: "/api/waste/v1",
  timeoutMs: 12000,
  fieldRoutes: {
    "line.totalWaste": "/mes/waste/line-total",
    "line.chipByProcess": "/mes/waste/process",
    "scrap.waterfalls.乙班": "/qms/scrap/shift-b"
  }
};
```

- 同页指向同一路径的字段会自动合并为一次请求。
- 各上游系统必须返回**相同的 `snapshotId` 与 `asOf`**；若批次不一致，前端会隔离报错字段，绝不混合展示不同时间点的快照。
- 如上游系统接口字段结构与 `openapi.json` 不一致，建议在 API 网关 / BFF 层完成适配映射，而非侵入 UI 组件。
