# 无头数据接口接入说明

此处约定前端读取方式。项目仅含前端。`tests/browser.mjs` 中的回环服务只为自动验收提供隔离的测试响应，不参与部署，不连接生产系统。数据库、Excel 与 MES/生产系统的接入规划见 [数据源接入指南](DATA_INTEGRATION.md)。

## 接入步骤

将 `dist/` 整个目录发布到同一站点（缓存策略、安全响应头、Nginx/IIS 配置与发布回滚流程见 [部署说明](DEPLOY.md)）。修改部署目录中的 `config.js`（无需重建前端），以同源反向代理为例：

```js
window.WASTE_DASHBOARD_CONFIG = {
  mode: "http",
  apiBase: "/api/waste/v1",
  timeoutMs: 12000,
  fieldRoutes: {
    "line.totalWaste": "/metrics/line/total",
    "scrap.waterfalls.乙班": "/metrics/scrap/shift-b"
  }
}
```

- 分层配置优先级（`window.WASTE_DASHBOARD_CONFIG` > `VITE_*` 构建环境变量 > 默认安全值）见 [环境配置说明](ENVIRONMENT.md)。
- `fieldRoutes` 可省略，默认每页一个请求。仅在某项由独立服务提供时设置覆盖路径，配置键为“页名.字段名”（全部 29 个键见 [对照表](SCOPE.md)）。同页指向同一路径的字段自动合并请求。
- 路径可以是站内绝对路径或完整 HTTP(S) 地址，不在路径中放查询串、凭据或散列。部署配置不含长期密钥。前端使用同源会话，跨域服务需另行适配网关、跨域规则和认证方式。
- `mode: "mock"` 用于本地展示；在 Vite 生产构建中 `src/mocks/` 被拆分为独立异步 chunk，`http` 模式下不会被浏览器请求。离线单文件备用版 `浪费统计看板-百事.html` 固定为演示模式，不读取相邻的 `config.js`。
- 正式模式遇到超时、未登录（401）、无权限（403）、SSO 跳转（3xx）、缺字段、无效 JSON、非法运行时配置或响应格式错误时，只显示对应提示（如网关返回 `X-Request-Id` / `X-Trace-Id` / `X-Correlation-Id` 会安全展示编号），绝不切换到演示数据。

## 请求

| GET 路径 | 参数 | 作用 |
| --- | --- | --- |
| /options | 无 | 返回可选年份与检测项。首次打开产线或明细时获取 |
| /solid | 无 | 本月、环比、MTD、生产与仓库各自的统计区间、近 30 天 |
| /line | line，按需带 period、shift、inspection | 产线页全部指标和图表 |
| /scrap | line，按需带 period、shift | Scrap 明细，不携带检测项 |

- `line` 取 `PCS0` 或 `STAX-1`。`period` 是 `YYYY`、`YYYY-MM` 或 `YYYY-MM-DD`。选择年、月、日时前端按所选精度传参，不自行扩展起止时间。未传表示使用服务端默认窗口。
- `shift` 是 `甲班`、`乙班` 或 `丙班`，全部班次时省略。`inspection` 为选项返回的稳定 ID，全部检测项时省略。生产线与班次筛选必须由数据端执行。
- `GET /options` 返回 `years: number[]` 与 `inspections: {id,label}[]`。本版约定全局可用的选项列表，同个页面会话内复用。接口应只返回当前用户可用的范围。
- 客户端发送 `Accept: application/json`，使用 `cache: no-store`、`redirect: manual`。每次切换路由或筛选取消旧请求，并按当前查询键核对渲染状态。

## 响应结构

`options` 返回选项本体，其他请求返回 `snapshotId`、`asOf` 和 `data`。下例为独立指标服务的最小响应，数字仅用于说明结构。

```json
{
  "snapshotId": "demo-20261215-1600",
  "asOf": "2026-12-15T16:00:00+08:00",
  "data": {
    "totalWaste": { "value": 128.4, "unit": "kg", "definition": "联调示例" }
  }
}
```

- `snapshotId` 和带时区的 `asOf` 标识数据批次。顶栏按 `Asia/Shanghai` 展示并标注“（北京时间）”。分流时各来源的两个字段均须一致。优先采用整页响应作为基准，不同批次的模块提示重新加载，不混合展示。
- 整页请求返回全量键，分流请求至少返回所负责的键。明细瀑布图使用嵌套结构，例如 `data.waterfalls["乙班"]`，分项按 `steps` 中的顺序展示，`totalPct` 独立读取。
- 无数据请显式返回 `null` 或约定的空数组。零值直接显示为零。缺少应返回的键、字符串数字、重复 ID、非有限数字或系列长度错误按模块报告。百分比使用百分数数值，例如 `50.9` 显示为 50.9%，不传 0.509。环比允许负数。
- 堆叠图和折线图使用 `labels`、`unit` 及 `series[{id,label,values}]`。各系列点数必须与横轴一致，按业务顺序排列。折线空值断开。近 30 天最多返回 30 个点，按时间升序，采用 YYYY-MM-DD 标签，单位 kg。
- 月重量和排名为 kg，TOP3 两列为 t。`productionPeriod` 与 `warehousePeriod` 分别提供展示区间。排名按接口顺序展示。付费和回收分别为 `paid` 与 `recovery`。废薯片使用 `id: "chips"`，中文名称“废薯片”也可识别。
- 占比数组与检测项使用稳定的 `id` 和 `label`。完整占比分项之和应约为 100%，前端仅允许合计偏差不超过 0.5 个百分点以容纳展示精度。
- 库存、计量、班次边界、跨日规则、统计分母以及权限口径由上游确定。前端不根据不同图表推导业务结论。

## 联调资料

[OpenAPI 3.1 说明](openapi.json) 由 `npm run contract` 生成。下列样本只用作结构参考（基于 2026-11-16 ~ 2026-12-15 演示账本）：

- [选项](examples/options.json)
- [固废分析](examples/solid.json)
- [产线浪费管理](examples/line.json)
- [Scrap 明细](examples/scrap.json)

线上启用真实接口前须用工厂认可的样本验证完成。
