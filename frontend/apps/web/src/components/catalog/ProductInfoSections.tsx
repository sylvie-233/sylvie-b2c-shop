'use client';

import { Icon } from '@sylvie/ui';
import type { ProductDetail } from './types';

export interface ProductInfoSectionsProps {
  product: ProductDetail;
}

/**
 * 规格参数（基础信息 + attributes 表）与图文详情（detailHtml + detailImages）。
 */
export function ProductInfoSections({ product }: ProductInfoSectionsProps) {
  const rows: Array<{ name: string; value: string }> = [];
  if (product.productNo) rows.push({ name: '商品编号', value: product.productNo });
  if (product.brandName) rows.push({ name: '品牌', value: product.brandName });
  if (product.categoryName) rows.push({ name: '类目', value: product.categoryName });
  for (const attr of product.attributes ?? []) {
    if (attr.name && attr.value) rows.push({ name: attr.name, value: attr.value });
  }

  const packingList = (product.attributes ?? [])
    .filter((attr) => attr.name.includes('包装'))
    .flatMap((attr) => attr.value.split(/[、,，\n]/))
    .map((item) => item.trim())
    .filter(Boolean);

  const detailImages = (product.detailImages ?? []).filter((url) => Boolean(url && url.trim()));
  const hasDetailHtml = Boolean(product.detailHtml && product.detailHtml.trim());
  const hasDetail = hasDetailHtml || detailImages.length > 0;

  return (
    <div className="mt-5 space-y-5 sm:mt-6">
      {/* 规格参数 */}
      <section
        id="attributes"
        aria-labelledby="product-attributes-title"
        className="scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-6"
      >
        <h2
          id="product-attributes-title"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-900"
        >
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
          规格参数
        </h2>

        {rows.length > 0 ? (
          <dl className="mt-4 grid gap-x-8 sm:grid-cols-2">
            {rows.map((row, index) => (
              <div
                key={`${row.name}-${index}`}
                className="flex gap-3 border-b border-ink-100 py-2.5 text-sm last:border-b-0"
              >
                <dt className="w-24 shrink-0 text-ink-500">{row.name}</dt>
                <dd className="min-w-0 flex-1 break-words text-ink-800">{row.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-4 text-sm text-ink-500">暂无规格参数</p>
        )}
      </section>

      {/* 包装清单 */}
      <section
        id="packing"
        aria-labelledby="product-packing-title"
        className="scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-6"
      >
        <h2
          id="product-packing-title"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-900"
        >
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
          包装清单
        </h2>
        <ul className="mt-4 grid gap-2 text-sm text-ink-700 sm:grid-cols-2">
          {(packingList.length > 0
            ? packingList
            : ['商品主体 × 1', '配件 × 1', '使用说明 × 1', '包装 × 1']
          ).map((item, index) => (
            <li key={`${item}-${index}`} className="flex items-center gap-2 rounded-lg bg-ink-50/70 px-3 py-2">
              <Icon name="check-circle" size={15} className="shrink-0 text-success-600" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 图文详情 */}
      <section
        id="details"
        aria-labelledby="product-details-title"
        className="scroll-mt-24 rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-6"
      >
        <h2
          id="product-details-title"
          className="flex items-center gap-2 text-lg font-bold tracking-tight text-ink-900"
        >
          <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-full bg-brand-500" />
          图文详情
        </h2>

        {hasDetail ? (
          <div className="mt-4">
            {hasDetailHtml ? (
              <div
                className="max-w-none text-sm leading-7 text-ink-700 [&>*:first-child]:mt-0 [&_a]:text-brand-600 [&_a]:underline [&_h1]:mt-4 [&_h1]:text-xl [&_h1]:font-bold [&_h1]:text-ink-900 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink-900 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:text-ink-900 [&_img]:my-3 [&_img]:max-w-full [&_img]:rounded-xl [&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_p]:leading-7 [&_strong]:font-semibold [&_strong]:text-ink-900 [&_table]:w-full [&_table]:text-left [&_td]:border [&_td]:border-ink-200 [&_td]:p-2 [&_th]:border [&_th]:border-ink-200 [&_th]:p-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5"
                dangerouslySetInnerHTML={{ __html: product.detailHtml }}
              />
            ) : null}

            {detailImages.length > 0 ? (
              <div className="mx-auto mt-4 max-w-3xl space-y-4">
                {detailImages.map((url, index) => (
                  <img
                    key={`${url}-${index}`}
                    src={url}
                    alt={`${product.name} 详情图 ${index + 1}`}
                    loading="lazy"
                    decoding="async"
                    className="w-full rounded-xl border border-ink-100 bg-surface object-contain"
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="mt-4 flex flex-col items-center justify-center rounded-xl bg-ink-50 py-10 text-center">
            <Icon name="file-text" size={28} className="text-ink-300" strokeWidth={1.5} />
            <p className="mt-2 text-sm text-ink-500">暂无图文详情</p>
          </div>
        )}
      </section>
    </div>
  );
}

export default ProductInfoSections;
