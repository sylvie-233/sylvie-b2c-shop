import Link from 'next/link';

interface FooterLinkGroup {
  title: string;
  links: string[];
}

const LINK_GROUPS: ReadonlyArray<FooterLinkGroup> = [
  { title: '购物指南', links: ['购物流程', '会员权益', '常见问题'] },
  { title: '配送方式', links: ['配送范围', '运费说明', '发货时效'] },
  { title: '支付方式', links: ['在线支付', '支付安全', '发票说明'] },
  { title: '售后服务', links: ['退换货政策', '退款说明', '联系客服'] },
];

/** 全站页脚：品牌简介 + 服务承诺 + 帮助入口 + 版权信息。 */
export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-10 bg-ink-950 pb-28 text-ink-300 md:mt-14 md:pb-0">
      <div className="shop-container">
        {/* 品牌与链接 */}
        <div className="grid gap-8 py-9 md:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))] md:gap-6 md:py-10">
          <div className="max-w-sm">
            <Link
              href="/"
              aria-label="Sylvie 商城首页"
              className="inline-flex items-baseline rounded-lg focus-visible:ring-2 focus-visible:ring-brand-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 focus-visible:outline-none"
            >
              <span className="text-[22px] leading-none font-bold tracking-[-0.03em] text-white">
                Sylvie
              </span>
              <span
                aria-hidden="true"
                className="ml-[3px] inline-block h-[6px] w-[6px] rounded-[1px] bg-brand-500"
              />
              <span className="ml-1.5 text-xs font-medium tracking-[0.18em] text-ink-400">商城</span>
            </Link>
            <Link
              href="/service"
              className="mt-5 inline-flex items-center gap-2 text-xs text-ink-400 transition-colors hover:text-white"
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-success-500" />
              在线客服 · 每日 9:00–22:00
            </Link>
          </div>

          {LINK_GROUPS.map((group) => (
            <div key={group.title}>
              <h2 className="text-sm font-semibold tracking-wide text-white">{group.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {group.links.map((label) => (
                  <li key={label}>
                    <Link
                      href={label === '联系客服' ? '/service' : '/help'}
                      className="rounded text-sm text-ink-400 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-brand-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 focus-visible:outline-none"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* 版权 */}
        <div className="flex flex-col gap-2 border-t border-white/10 py-5 text-xs text-ink-400 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} Sylvie 商城 · 保留所有权利</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
