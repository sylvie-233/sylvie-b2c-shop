import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * 从唯一接口事实来源生成小程序类型：
 * contracts/openapi.yaml → @sylvie/api-client/src/schema.d.ts → miniprogram/types/api-schema.d.ts。
 * 小程序运行时无法直接加载 workspace TS 包，因此只同步生成类型声明，不手写 DTO。
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = path.resolve(root, '../../packages/api-client/src/schema.d.ts');
const target = path.resolve(root, 'miniprogram/types/api-schema.d.ts');

if (!fs.existsSync(source)) {
  console.error(`[generate-api-types] 未找到已生成的契约类型：${source}`);
  console.error('请先在 frontend 目录执行 pnpm --filter @sylvie/api-client generate');
  process.exit(1);
}

const header = [
  '/* eslint-disable */',
  '/* 本文件由 frontend/apps/mini/scripts/generate-api-types.mjs 自动生成，请勿手工修改。 */',
  '/* 类型来源：contracts/openapi.yaml → @sylvie/api-client。 */',
  '',
].join('\n');

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${header}${fs.readFileSync(source, 'utf8')}`, 'utf8');
console.log(`[generate-api-types] 已同步契约类型 → ${path.relative(root, target)}`);
