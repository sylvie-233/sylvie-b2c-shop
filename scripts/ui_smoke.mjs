#!/usr/bin/env node
/**
 * Sylvie B2C Shop 前端页面巡检（Headless Chrome CDP）。
 *
 * 前置：
 *   1. 后端运行于 :8081，Web 构建并运行于 :3000（pnpm --filter @sylvie/web start），
 *      Admin 运行于 :5173（pnpm --filter @sylvie/admin dev 或 preview）。
 *   2. 本机安装 Chrome / Edge（可用 CHROME_PATH 指定）。
 *
 * 用法：
 *   node scripts/ui_smoke.mjs
 *
 * 行为：
 *   - 通过 API 获取演示会员与管理员 Token，写入对应 localStorage 后逐页访问；
 *   - 检查页面是否白屏 / 出现 Runtime Error / console.error / 5xx 接口；
 *   - 输出截图到 UI_SHOT_DIR（默认系统临时目录 sylvie-ui-shots）；
 *   - 任一页面失败时退出码为 1。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BACKEND = (process.env.BACKEND_URL || 'http://127.0.0.1:8081').replace(/\/$/, '');
const WEB = (process.env.WEB_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const ADMIN = (process.env.ADMIN_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
const OUT_DIR = process.env.UI_SHOT_DIR || path.join(os.tmpdir(), 'sylvie-ui-shots');
const CDP_PORT = Number(process.env.CDP_PORT || 9555);
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];

function fail(name, detail) {
  results.push({ name, ok: false, detail });
  console.log(`  [FAIL] ${name} -> ${detail}`);
}
function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`  [PASS] ${name}${detail ? ' ' + detail : ''}`);
}

async function api(method, pathName, body, token) {
  const res = await fetch(BACKEND + pathName, {
    method,
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json };
}

function findChrome() {
  for (const p of CHROME_CANDIDATES) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('未找到 Chrome/Edge，可设置 CHROME_PATH 环境变量');
}

async function launchChrome() {
  const exe = findChrome();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'sylvie-ui-profile-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--hide-scrollbars',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${profile}`,
    '--window-size=1440,1100',
    'about:blank',
  ];
  const proc = spawn(exe, args, { stdio: 'ignore', windowsHide: true });
  const versionUrl = `http://127.0.0.1:${CDP_PORT}/json/version`;
  let version = null;
  for (let i = 0; i < 60; i++) {
    await sleep(300);
    try {
      const r = await fetch(versionUrl);
      if (r.ok) { version = await r.json(); break; }
    } catch { /* retry */ }
  }
  if (!version) {
    proc.kill();
    throw new Error('Chrome 远程调试端口未就绪');
  }
  let page = null;
  for (let i = 0; i < 30; i++) {
    const list = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
    page = list.find((t) => t.type === 'page');
    if (page) break;
    await sleep(200);
  }
  if (!page) {
    proc.kill();
    throw new Error('未找到 Chrome page target');
  }
  return { proc, profile, page };
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
    });
    this.ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const p = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(msg.error.message)); else p.resolve(msg.result);
        return;
      }
      if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        this.events.push('EXCEPTION ' + (d.exception?.description || d.text || '').slice(0, 200));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        if (!/favicon/i.test(text)) this.events.push('CONSOLE_ERROR ' + text.slice(0, 200));
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const t = msg.params.entry.text || '';
        const u = msg.params.entry.url || '';
        if (!/favicon|net::ERR_ABORTED/i.test(t + ' ' + u)) this.events.push('LOG_ERROR ' + (t + (u ? ' @' + u : '')).slice(0, 220));
      } else if (msg.method === 'Network.responseReceived') {
        const r = msg.params.response;
        if (r.status >= 500) this.events.push(`HTTP_${r.status} ${r.url.slice(0, 160)}`);
      }
    };
  }
  async send(method, params = {}) {
    await this.ready;
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  }
  async waitFor(expression, timeout = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeout) {
      try { if (await this.eval(expression)) return true; } catch { /* retry */ }
      await sleep(200);
    }
    return false;
  }
  clearEvents() { this.events = []; }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function visit(cdp, base, route, opts = {}) {
  const { height = 1000, waitMs = 1300, expect = null, shot = null, label = route } = opts;
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height, deviceScaleFactor: 1, mobile: false });
  cdp.clearEvents();
  await cdp.send('Page.navigate', { url: base + route });
  await cdp.waitFor(`document.readyState === 'complete' && document.body && document.body.innerText.trim().length > 20`, 18000);
  await sleep(waitMs);
  // 等骨架屏基本结束：若存在 aria-busy 或常见 animate-pulse，最多再等 2s
  await cdp.waitFor(`document.querySelectorAll('.animate-pulse').length < 6`, 2500);
  await sleep(300);
  const info = await cdp.eval(`(() => { const t = document.body.innerText || ''; return { path: location.pathname + location.search, title: document.title, len: t.trim().length, head: t.slice(0, 220), hasPlaceholder: t.includes('页面建设中'), hasAppError: /Application error|Unhandled Runtime Error|This page could not be found|404/i.test(t) }; })()`);
  const events = [...cdp.events];
  const problems = [];
  if (info.len < 60) problems.push(`内容过短(len=${info.len})`);
  if (info.hasAppError) problems.push('出现错误页/404');
  if (info.hasPlaceholder) problems.push('仍为占位页面');
  if (expect && !info.head.includes(expect)) problems.push(`未找到预期文案「${expect}」`);
  if (events.length) problems.push(events.slice(0, 3).join(' | '));
  if (shot) {
    try {
      const png = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      fs.writeFileSync(path.join(OUT_DIR, shot), Buffer.from(png.data, 'base64'));
    } catch { /* ignore screenshot errors */ }
  }
  if (problems.length) fail(label, `${info.path} :: ${problems.join(' ; ')}`);
  else pass(label, `${info.path} len=${info.len}`);
}

async function setLocalStorage(cdp, origin, key, value) {
  await cdp.send('Page.navigate', { url: origin + '/' });
  await cdp.waitFor(`document.readyState === 'complete'`, 12000);
  await cdp.eval(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))}); true`);
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  console.log(`UI smoke: WEB=${WEB} ADMIN=${ADMIN} BACKEND=${BACKEND}`);
  console.log(`Screenshots -> ${OUT_DIR}`);

  // 1. 准备 Token
  const adminLogin = await api('POST', '/api/admin/auth/login', { username: 'admin', password: 'Admin@123456' });
  if (adminLogin.status !== 200 || adminLogin.json?.code !== 0) throw new Error('管理员登录失败: ' + JSON.stringify(adminLogin.json));
  const adminAuth = adminLogin.json.data;
  const memberLogin = await api('POST', '/api/portal/auth/login', { mobile: '13800138000', password: '123456' });
  if (memberLogin.status !== 200 || memberLogin.json?.code !== 0) throw new Error('会员登录失败: ' + JSON.stringify(memberLogin.json));
  const memberAuth = memberLogin.json.data;
  const memberToken = memberAuth.accessToken;
  const adminToken = adminAuth.accessToken;

  // 取演示会员订单号与后台任意订单号（两者可能不同）
  let memberOrderNo = null;
  try {
    const r = await api('GET', '/api/portal/orders?page=1&size=1', undefined, memberToken);
    memberOrderNo = r.json?.data?.list?.[0]?.orderNo ?? null;
  } catch { /* ignore */ }
  let orderNo = null;
  try {
    const r = await api('GET', '/api/admin/orders?page=1&size=1', undefined, adminToken);
    orderNo = r.json?.data?.list?.[0]?.orderNo ?? null;
  } catch { /* ignore */ }
  if (!orderNo) orderNo = memberOrderNo || '2026121900000001';
  // 前台详情页需使用演示会员自己的售后单；后台详情页任意一单均可
  let memberAfterSaleNo = null;
  try {
    const r = await api('GET', '/api/portal/after-sales?page=1&size=1', undefined, memberToken);
    memberAfterSaleNo = r.json?.data?.list?.[0]?.afterSaleNo ?? null;
  } catch { /* ignore */ }
  let adminAfterSaleNo = memberAfterSaleNo;
  try {
    const r = await api('GET', '/api/admin/after-sales?page=1&size=1', undefined, adminToken);
    adminAfterSaleNo = r.json?.data?.list?.[0]?.afterSaleNo ?? adminAfterSaleNo;
  } catch { /* ignore */ }

  const { proc, profile, page } = await launchChrome();
  const cdp = new Cdp(page.webSocketDebuggerUrl);
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    // ============ Web 前台 ============
    console.log('\n== Web 前台（公开页面） ==');
    const web = await api('GET', '/health/live');
    if (web.status !== 200) fail('backend alive', String(web.status)); else pass('backend alive');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    cdp.clearEvents();
    await cdp.send('Page.navigate', { url: WEB + '/login' });
    await cdp.waitFor(`document.readyState === 'complete' && document.querySelectorAll('input').length >= 1`, 15000);
    await sleep(500);
    const webLoginInfo = await cdp.eval(`({ path: location.pathname, inputs: document.querySelectorAll('input').length, text: document.body.innerText.slice(0, 300) })`);
    if (webLoginInfo.path === '/login' && webLoginInfo.inputs >= 1 && /登录|验证码|手机号/.test(webLoginInfo.text)) {
      pass('web login page', `inputs=${webLoginInfo.inputs}`);
    } else {
      fail('web login page', JSON.stringify(webLoginInfo).slice(0, 180));
    }

    await setLocalStorage(cdp, WEB, 'sylvie-web-auth', {
      state: { accessToken: memberAuth.accessToken, refreshToken: memberAuth.refreshToken, member: memberAuth.member },
      version: 0,
    });

    const webPublic = [
      ['/', { height: 2400, shot: 'web-home.png', expect: 'Sylvie' }],
      ['/category/1', { shot: 'web-category-1.png', expect: '手机数码' }],
      ['/category/9', { expect: '旗舰手机' }],
      ['/search?keyword=' + encodeURIComponent('手机'), { expect: '手机' }],
      ['/product/1', { height: 1600, shot: 'web-product-1.png', expect: '小米 15 Pro' }],
      ['/product/9', { expect: '小米 Buds 5 Pro' }],
      ['/coupons', { shot: 'web-coupons.png' }],
      ['/activities', { expect: '活动' }],
      ['/activities/1', { expect: '限时折扣' }],
      ['/topics/new-arrivals', { height: 1600, shot: 'web-topic.png', expect: '新品首发' }],
      ['/help', { expect: '帮助' }],
      ['/help/1', { expect: '帮助' }],
      ['/announcements/1', { expect: '公告' }],
      ['/service', { expect: '客服中心' }],
    ];
    for (const [route, opts] of webPublic) {
      await visit(cdp, WEB, route, { label: 'web ' + route, ...opts });
    }

    console.log('\n== Web 前台（登录态页面） ==');
    const webAuth = [
      ['/cart', {}],
      ['/checkout?skuId=1&quantity=1', { height: 1500, shot: 'web-checkout.png', expect: '确认订单' }],
      ['/orders', { shot: 'web-orders.png' }],
      ...(memberOrderNo ? [[`/orders/${memberOrderNo}`, { height: 1600, shot: 'web-order-detail.png', expect: memberOrderNo }]] : []),
      ['/after-sales', {}],
      ['/member', { shot: 'web-member.png' }],
      ['/member/profile', {}],
      ['/member/addresses', {}],
      ['/member/points', {}],
      ['/member/coupons', {}],
      ['/member/favorites', {}],
      ['/member/footprints', {}],
      ['/member/messages', {}],
      ['/member/security', {}],
    ];
    for (const [route, opts] of webAuth) {
      await visit(cdp, WEB, route, { label: 'web(auth) ' + route, ...opts });
    }
    if (memberAfterSaleNo) {
      await visit(cdp, WEB, `/after-sales/${memberAfterSaleNo}`, { label: 'web(auth) /after-sales/' + memberAfterSaleNo, expect: memberAfterSaleNo });
    }

    // ============ Admin 管理后台 ============
    console.log('\n== Admin 管理后台 ==');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    cdp.clearEvents();
    await cdp.send('Page.navigate', { url: ADMIN + '/login' });
    await cdp.waitFor(`document.readyState === 'complete' && document.querySelectorAll('input').length >= 2`, 15000);
    await sleep(500);
    const adminLoginInfo = await cdp.eval(`({ path: location.pathname, inputs: document.querySelectorAll('input').length, text: document.body.innerText.slice(0, 300) })`);
    if (adminLoginInfo.path === '/login' && adminLoginInfo.inputs >= 2 && /管理后台|用户名|密码/.test(adminLoginInfo.text)) {
      pass('admin login page', `inputs=${adminLoginInfo.inputs}`);
    } else {
      fail('admin login page', JSON.stringify(adminLoginInfo).slice(0, 180));
    }

    await setLocalStorage(cdp, ADMIN, 'sylvie-admin-auth', {
      state: { accessToken: adminAuth.accessToken, refreshToken: adminAuth.refreshToken, admin: adminAuth.admin },
      version: 1,
    });

    const adminRoutes = [
      ['/dashboard', { expect: '数据看板', shot: 'admin-dashboard.png', waitMs: 2000 }],
      ['/products/list', { expect: '商品', shot: 'admin-products.png' }],
      ['/products/edit', { expect: '商品' }],
      ['/products/edit/1', { height: 1500, expect: '小米 15 Pro' }],
      ['/products/categories', { expect: '类目' }],
      ['/products/brands', { expect: '品牌' }],
      ['/products/attributes', { expect: '属性' }],
      ['/products/specs', { expect: '规格' }],
      ['/products/reviews', { expect: '评价' }],
      ['/products/hot-keywords', { expect: '搜索热词' }],
      ['/inventory/stocks', { expect: '库存' }],
      ['/inventory/logs', { expect: '库存' }],
      ['/inventory/stocktakes', { expect: '盘点' }],
      ['/inventory/orders', { expect: '入库' }],
      ['/orders/list', { expect: '订单', shot: 'admin-orders.png' }],
      [`/orders/${orderNo}`, { height: 1500, expect: orderNo, shot: 'admin-order-detail.png' }],
      ['/after-sales/list', { expect: '售后' }],
      ...(adminAfterSaleNo ? [[`/after-sales/${adminAfterSaleNo}`, { expect: adminAfterSaleNo }]] : []),
      ['/marketing/coupons', { expect: '优惠券', shot: 'admin-coupons.png' }],
      ['/marketing/activities', { expect: '活动' }],
      ['/marketing/stats', { expect: '活动' }],
      ['/members', { expect: '会员' }],
      ['/members/1', { expect: '演示会员' }],
      ['/members/tags', { expect: '会员标签' }],
      ['/csc/tickets', { expect: '客服工单' }],
      ['/csc/canned', { expect: '话术' }],
      ['/content/floors', { expect: '楼层' }],
      ['/content/banners', { expect: 'Banner' }],
      ['/content/topics', { expect: '专题' }],
      ['/content/announcements', { expect: '公告' }],
      ['/content/help', { expect: '帮助' }],
      ['/finance/payments', { expect: '收款' }],
      ['/finance/refunds', { expect: '退款' }],
      ['/finance/reconciliation', { expect: '对账' }],
      ['/finance/invoices', { expect: '发票' }],
      ['/finance/summary', { expect: '汇总', waitMs: 1600 }],
      ['/reports/products', { expect: '商品', waitMs: 1600 }],
      ['/reports/inventory', { expect: '库存', waitMs: 1600 }],
      ['/reports/traffic', { expect: '流量来源', waitMs: 1600 }],
      ['/system/admins', { expect: '管理员' }],
      ['/system/roles', { expect: '角色' }],
      ['/system/logs', { expect: '日志' }],
      ['/system/settings', { expect: '参数' }],
      ['/system/dicts', { expect: '字典' }],
      ['/system/templates', { expect: '消息模板' }],
    ];
    for (const [route, opts] of adminRoutes) {
      await visit(cdp, ADMIN, route, { label: 'admin ' + route, ...opts });
    }
  } finally {
    cdp.close();
    try { proc.kill(); } catch { /* ignore */ }
    await sleep(300);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n====================\nRESULT: ${results.length - failed.length}/${results.length} passed, ${failed.length} failed`);
  for (const f of failed) console.log(`  FAILED: ${f.name} -> ${f.detail}`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error('FATAL', err);
  process.exit(2);
});
