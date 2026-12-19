import { Empty, IconButton, Input, Select, Tag } from '@sylvie/ui';
import type { SkuRowState } from './sku-matrix';
import { SkuImageUpload } from './SkuImageUpload';

export interface SkuTableProps {
  rows: SkuRowState[];
  errors: Record<string, string>;
  onChange: (key: string, patch: Partial<SkuRowState>) => void;
  onRemove: (key: string) => void;
}

function CellError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1 text-[11px] leading-3 text-danger-600">{message}</p>;
}

const TH_CLASS =
  'sticky top-0 z-10 border-b border-ink-200 bg-ink-50 px-2.5 py-2 text-left text-[11px] font-medium whitespace-nowrap text-ink-500';
const TD_CLASS = 'px-2.5 py-2.5 align-top';

/**
 * 商品 SKU 矩阵编辑表：横向滚动 + 吸顶表头。
 * - 已有 SKU（带 id）库存只读，新增 SKU 可填写初始库存；
 * - 单价/名称/编码等字段逐格校验，错误就地展示。
 */
export function SkuTable({ rows, errors, onChange, onRemove }: SkuTableProps) {
  const err = (rowKey: string, field: string) => errors[`sku.${rowKey}.${field}`];

  return (
    <div className="overflow-auto rounded-xl border border-ink-200" style={{ maxHeight: 620 }}>
      <table className="w-full min-w-[1760px] border-collapse text-left text-xs">
        <thead>
          <tr>
            <th scope="col" className={`${TH_CLASS} w-12 text-center`}>
              序号
            </th>
            <th scope="col" className={`${TH_CLASS} w-[148px]`}>
              规格值
            </th>
            <th scope="col" className={`${TH_CLASS} w-[168px]`}>
              SKU 编码 <span className="text-danger-500">*</span>
            </th>
            <th scope="col" className={`${TH_CLASS} w-[168px]`}>
              SKU 名称 <span className="text-danger-500">*</span>
            </th>
            <th scope="col" className={`${TH_CLASS} w-[108px]`}>
              售价 <span className="text-danger-500">*</span>
            </th>
            <th scope="col" className={`${TH_CLASS} w-[108px]`}>
              划线价
            </th>
            <th scope="col" className={`${TH_CLASS} w-[108px]`}>
              会员价
            </th>
            <th scope="col" className={`${TH_CLASS} w-[108px]`}>
              成本价
            </th>
            <th scope="col" className={`${TH_CLASS} w-[92px]`}>
              重量(kg)
            </th>
            <th scope="col" className={`${TH_CLASS} w-[144px]`}>
              条形码
            </th>
            <th scope="col" className={`${TH_CLASS} w-[104px]`}>
              图片
            </th>
            <th scope="col" className={`${TH_CLASS} w-[80px]`}>
              限购
            </th>
            <th scope="col" className={`${TH_CLASS} w-[92px]`}>
              状态
            </th>
            <th scope="col" className={`${TH_CLASS} w-[76px]`}>
              排序
            </th>
            <th scope="col" className={`${TH_CLASS} w-[122px]`}>
              库存
            </th>
            <th scope="col" className={`${TH_CLASS} w-[60px] text-center`}>
              操作
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={16} className="px-4 py-2">
                <Empty
                  size="sm"
                  icon="package"
                  title="暂无 SKU"
                  description="配置规格维度后点击「生成 SKU 矩阵」，或直接点击「新增 SKU」添加"
                />
              </td>
            </tr>
          ) : (
            rows.map((row, index) => {
              const isExisting = row.id !== undefined;
              const specEntries = Object.entries(row.specValues);
              const specsError = err(row.key, 'spec') ?? errors[`spec.${row.key}`];
              return (
                <tr key={row.key} className="border-b border-ink-100 last:border-0 hover:bg-ink-50/40">
                  <td className={`${TD_CLASS} text-center text-ink-500 tabular-nums`}>
                    {index + 1}
                  </td>
                  <td className={TD_CLASS}>
                    {specEntries.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {specEntries.map(([dimName, value]) => (
                          <Tag
                            key={dimName}
                            tone="brand"
                            size="sm"
                            title={`${dimName}：${value}`}
                          >
                            {dimName}:{value}
                          </Tag>
                        ))}
                      </div>
                    ) : (
                      <span className="text-[11px] text-ink-400">默认规格</span>
                    )}
                    <CellError message={specsError} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.skuCode}
                      maxLength={64}
                      placeholder="如 SKU-001"
                      aria-label={`第 ${index + 1} 行 SKU 编码`}
                      invalid={Boolean(err(row.key, 'skuCode'))}
                      onChange={(event) => onChange(row.key, { skuCode: event.target.value })}
                    />
                    <CellError message={err(row.key, 'skuCode')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.name}
                      maxLength={128}
                      placeholder="留空则按规格值自动生成"
                      aria-label={`第 ${index + 1} 行 SKU 名称`}
                      invalid={Boolean(err(row.key, 'name'))}
                      onChange={(event) =>
                        onChange(row.key, { name: event.target.value, autoName: false })
                      }
                    />
                    <CellError message={err(row.key, 'name')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.price}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`第 ${index + 1} 行售价`}
                      invalid={Boolean(err(row.key, 'price'))}
                      onChange={(event) => onChange(row.key, { price: event.target.value })}
                    />
                    <CellError message={err(row.key, 'price')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.marketPrice}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`第 ${index + 1} 行划线价`}
                      invalid={Boolean(err(row.key, 'marketPrice'))}
                      onChange={(event) =>
                        onChange(row.key, { marketPrice: event.target.value })
                      }
                    />
                    <CellError message={err(row.key, 'marketPrice')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.memberPrice}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`第 ${index + 1} 行会员价`}
                      invalid={Boolean(err(row.key, 'memberPrice'))}
                      onChange={(event) =>
                        onChange(row.key, { memberPrice: event.target.value })
                      }
                    />
                    <CellError message={err(row.key, 'memberPrice')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.costPrice}
                      inputMode="decimal"
                      placeholder="0.00"
                      aria-label={`第 ${index + 1} 行成本价`}
                      invalid={Boolean(err(row.key, 'costPrice'))}
                      onChange={(event) => onChange(row.key, { costPrice: event.target.value })}
                    />
                    <CellError message={err(row.key, 'costPrice')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.weight}
                      inputMode="decimal"
                      placeholder="0.000"
                      aria-label={`第 ${index + 1} 行重量`}
                      invalid={Boolean(err(row.key, 'weight'))}
                      onChange={(event) => onChange(row.key, { weight: event.target.value })}
                    />
                    <CellError message={err(row.key, 'weight')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.barcode}
                      maxLength={64}
                      placeholder="条形码"
                      aria-label={`第 ${index + 1} 行条形码`}
                      invalid={Boolean(err(row.key, 'barcode'))}
                      onChange={(event) => onChange(row.key, { barcode: event.target.value })}
                    />
                    <CellError message={err(row.key, 'barcode')} />
                  </td>
                  <td className={TD_CLASS}>
                    <SkuImageUpload
                      value={row.imageUrl}
                      onChange={(url) => onChange(row.key, { imageUrl: url })}
                    />
                    <CellError message={err(row.key, 'imageUrl')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.perUserLimit}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`第 ${index + 1} 行每用户限购`}
                      invalid={Boolean(err(row.key, 'perUserLimit'))}
                      onChange={(event) =>
                        onChange(row.key, { perUserLimit: event.target.value })
                      }
                    />
                    <CellError message={err(row.key, 'perUserLimit')} />
                  </td>
                  <td className={TD_CLASS}>
                    <Select
                      size="sm"
                      value={row.status}
                      aria-label={`第 ${index + 1} 行状态`}
                      options={[
                        { value: 1, label: '启用' },
                        { value: 0, label: '禁用' },
                      ]}
                      onChange={(event) =>
                        onChange(row.key, {
                          status: Number(event.target.value) === 0 ? 0 : 1,
                        })
                      }
                    />
                  </td>
                  <td className={TD_CLASS}>
                    <Input
                      size="sm"
                      value={row.sort}
                      inputMode="numeric"
                      placeholder="0"
                      aria-label={`第 ${index + 1} 行排序`}
                      invalid={Boolean(err(row.key, 'sort'))}
                      onChange={(event) => onChange(row.key, { sort: event.target.value })}
                    />
                    <CellError message={err(row.key, 'sort')} />
                  </td>
                  <td className={TD_CLASS}>
                    {isExisting ? (
                      <div>
                        <p className="flex h-8 items-center rounded-lg border border-ink-200 bg-ink-50 px-2.5 text-xs font-medium text-ink-700 tabular-nums">
                          {row.stockAvailable ?? 0}
                        </p>
                        <p className="mt-1 text-[11px] leading-3 text-ink-400">
                          只读，请到库存管理调整
                        </p>
                      </div>
                    ) : (
                      <>
                        <Input
                          size="sm"
                          value={row.initialStock}
                          inputMode="numeric"
                          placeholder="0"
                          aria-label={`第 ${index + 1} 行初始库存`}
                          invalid={Boolean(err(row.key, 'initialStock'))}
                          onChange={(event) =>
                            onChange(row.key, { initialStock: event.target.value })
                          }
                        />
                        <CellError message={err(row.key, 'initialStock')} />
                      </>
                    )}
                  </td>
                  <td className={`${TD_CLASS} text-center`}>
                    <IconButton
                      icon="trash"
                      label={`删除第 ${index + 1} 行 SKU`}
                      size="sm"
                      variant="ghost"
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      onClick={() => onRemove(row.key)}
                    />
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

export default SkuTable;
