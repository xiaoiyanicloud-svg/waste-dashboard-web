import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import * as z from 'zod'
import { catalogSchema, decode, envelope, fieldNames, fields, lines, pages, shifts } from '../src/services/contract.ts'
import { sampleBoard, sampleCatalog } from '../src/mocks/sampleData.ts'
import { defaults } from '../src/utils/route.ts'

const require = createRequire(import.meta.url)
const stringify = obj => JSON.stringify(obj, null, 2) + '\n'
const schema = zod => {
  const json = z.toJSONSchema(zod, { target: 'draft-2020-12', io: 'input' })
  delete json.$schema
  return json
}
const params = {
  line: { type: 'string', enum: lines },
  shift: { type: 'string', enum: shifts },
  period: { type: 'string', pattern: '^\\d{4}(-\\d{2}(-\\d{2})?)?$', examples: ['2026', '2026-12', '2026-12-15'] },
  inspection: { type: 'string', minLength: 1, maxLength: 100 }
}
const response = (name, example) => ({
  '200': {
    description: '同一快照中的数据，空值使用 null',
    content: { 'application/json': { schema: { $ref: '#/components/schemas/' + name }, example } }
  },
  '401': { description: '未登录' },
  '403': { description: '无权访问' },
  '503': { description: '暂不可用' }
})
const spec = {
  openapi: '3.1.0',
  info: {
    title: '浪费统计看板 · 前端接口约定草案',
    version: '2.0.0',
    description: '字段由前端校验模型生成。示例数据仅供联调。'
  },
  servers: [{ url: '/api/waste/v1' }],
  paths: {
    '/options': {
      get: { summary: '可选年份与检测项', operationId: 'getOptions', responses: response('Catalog', sampleCatalog) }
    }
  },
  components: { schemas: { Catalog: schema(catalogSchema) } }
}
const names = { solid: '固废分析', line: '产线浪费管理', scrap: '产线 Scrap 明细' }
const files = {}
for (const page of pages) {
  const shape = {}, waterfalls = {}
  for (const key of fieldNames(page)) {
    const validator = fields[page][key].nullable()
    if (key.startsWith('waterfalls.')) waterfalls[key.split('.')[1]] = validator
    else shape[key] = validator
  }
  if (page === 'scrap') shape.waterfalls = z.object(waterfalls).nullable()
  const packet = envelope.extend({ data: z.object(shape) })
  const example = sampleBoard(page, defaults)
  packet.parse(example)
  const view = decode(page, example)
  if (Object.keys(view.issues).length) throw new Error('Invalid example for ' + page)
  const id = page[0].toUpperCase() + page.slice(1) + 'Snapshot'
  spec.components.schemas[id] = schema(packet)
  const keys = page === 'solid' ? [] : page === 'line' ? ['line', 'period', 'shift', 'inspection'] : ['line', 'period', 'shift']
  spec.paths['/' + page] = {
    get: {
      summary: names[page],
      operationId: 'get' + id,
      parameters: keys.map(name => ({ name, in: 'query', required: name === 'line', schema: params[name] })),
      responses: response(id, example)
    }
  }
  files[page] = example
}
await mkdir('docs/examples', { recursive: true })
await writeFile('docs/openapi.json', stringify(spec))
for (const [name, data] of Object.entries({ options: sampleCatalog, ...files })) {
  await writeFile('docs/examples/' + name + '.json', stringify(data))
}
const notices = []
for (const pkg of ['react', 'react-dom', 'scheduler', 'zod']) {
  const file = require.resolve(pkg + '/package.json')
  const { version } = JSON.parse(await readFile(file, 'utf8'))
  const license = await readFile(join(dirname(file), 'LICENSE'), 'utf8')
  notices.push(pkg + ' ' + version + '\n\n' + license.trim())
}
await writeFile('docs/THIRD-PARTY-NOTICES.txt', notices.join('\n\n---------------------------------------------\n\n') + '\n')
console.log('Contract generated: ' + pages.flatMap(fieldNames).length + ' modules, 4 operations, 4 fixtures.')
