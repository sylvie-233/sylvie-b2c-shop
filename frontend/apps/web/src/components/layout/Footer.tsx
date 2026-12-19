import Link from 'next/link';
import { Icon, type IconName } from '@sylvie/ui';

interface FooterLinkGroup {
  title: string;
  links: string[];
}

const PROMISES: ReadonlyArray<{ icon: IconName; title: string; description: string }> = [
  { icon: 'shield', title: '正品保障', description: '官方直采，假一赔十' },
  { icon: 'truck', title: '极速发货', description: '现货 24 小时内发出' },
  { icon: 'rotate-ccw', title: '7 天无理由', description: '签收后 7 天内可退换' },
  { icon: 'headset', title: '贴心客服', description: '每日 9:00–22:00 在线' },
];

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
    <footer className="mt-12 bg-ink-950 pb-28 text-ink-300 md:mt-16 md:pb-0">
      <div className="shop-container">
        {/* 服务承诺 */}
        <div className="grid grid-cols-2 gap-4 border-b border-white/10 py-6 sm:grid-cols-4 sm:gap-6 sm:py-8">
          {PROMISES.map((item) => (
            <div key={item.title} className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-brand-400 ring-1 ring-white/10">
                <Icon name={item.icon} size={20} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                <p className="mt-0.5 text-xs text-ink-400">{item.description}</p>
              </div>
            </div>
          ))}
        </div>

        {/* 品牌与链接 */}
        <div className="grid gap-8 py-10 md:grid-cols-[1.5fr_repeat(4,minmax(0,1fr))] md:gap-6 md:py-12">
          <div className="max-w-sm">
            <Link
              href="/"
              aria-label="Sylvie 商城首页"
              className="inline-flex items-baseline rounded-lg focus-visible:ring-2 focus-visible:ring-brand-400/70 focus-visible:ring-offset-2 focus-visible:ring-offset-ink-950 focus-visible:outline-none"
            >
              <span className="text-2xl leading-none font-black tracking-[-0.045em] text-brand-400">
                Sylvie
              </span>
              <span
                aria-hidden="true"
                className="ml-0.5 inline-block h-2 w-2 rounded-full bg-brand-400 ring-2 ring-brand-500/30"
              />
              <span className="ml-1.5 text-xs font-medium tracking-wider text-ink-400">商城</span>
            </Link>
            <p className="mt-4 text-sm leading-6 text-ink-400">
              Sylvie 商城，专注科技好物与品质生活。我们精选手机数码、电脑办公、智能穿戴与
              家用电器，让每一次选购都省心、安心。
            </p>
            <Link
              href="/service"
              className="mt-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3.5 py-2 text-xs text-ink-300 transition-colors hover:bg-white/10 hover:text-white"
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
          <p>正品保障 · 极速发货 · 7 天无理由退换</p>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
