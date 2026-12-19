import { Suspense, lazy, type ReactElement } from 'react';
import { Navigate, createBrowserRouter } from 'react-router';
import { Spinner } from '@sylvie/ui';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { RequireAuth } from '@/components/layout/RequireAuth';
import { RequirePermission } from '@/components/layout/RequirePermission';

import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';

import ProductListPage from '@/pages/products/ProductListPage';
import HotKeywordsPage from '@/pages/products/HotKeywordsPage';
import ProductEditPage from '@/pages/products/ProductEditPage';
import CategoriesPage from '@/pages/products/CategoriesPage';
import BrandsPage from '@/pages/products/BrandsPage';
import AttributesPage from '@/pages/products/AttributesPage';
import SpecsPage from '@/pages/products/SpecsPage';
import ReviewsPage from '@/pages/reviews/ReviewsPage';

import StocksPage from '@/pages/inventory/StocksPage';
import InventoryLogsPage from '@/pages/inventory/LogsPage';
import StocktakesPage from '@/pages/inventory/StocktakesPage';
import StockOrdersPage from '@/pages/inventory/StockOrdersPage';

import OrderListPage from '@/pages/orders/OrderListPage';
import OrderDetailPage from '@/pages/orders/OrderDetailPage';

import AfterSaleListPage from '@/pages/aftersales/AfterSaleListPage';
import AfterSaleDetailPage from '@/pages/aftersales/AfterSaleDetailPage';

import TicketListPage from '@/pages/csc/TicketListPage';
import TicketDetailPage from '@/pages/csc/TicketDetailPage';
import CannedRepliesPage from '@/pages/csc/CannedRepliesPage';

import CouponsPage from '@/pages/marketing/CouponsPage';
import ActivitiesPage from '@/pages/marketing/ActivitiesPage';
import MarketingStatsPage from '@/pages/marketing/MarketingStatsPage';

import MemberListPage from '@/pages/members/MemberListPage';
import MemberDetailPage from '@/pages/members/MemberDetailPage';
import MemberTagsPage from '@/pages/members/MemberTagsPage';

import FloorsPage from '@/pages/content/FloorsPage';
import BannersPage from '@/pages/content/BannersPage';
import TopicsPage from '@/pages/content/TopicsPage';
import AnnouncementsPage from '@/pages/content/AnnouncementsPage';
import HelpPage from '@/pages/content/HelpPage';

import PaymentsPage from '@/pages/finance/PaymentsPage';
import RefundsPage from '@/pages/finance/RefundsPage';
import ReconciliationPage from '@/pages/finance/ReconciliationPage';
import InvoicesPage from '@/pages/finance/InvoicesPage';
import SummaryPage from '@/pages/finance/SummaryPage';

import ProductRankPage from '@/pages/reports/ProductRankPage';
import InventoryReportPage from '@/pages/reports/InventoryReportPage';
import TrafficReportPage from '@/pages/reports/TrafficReportPage';

import AdminsPage from '@/pages/system/AdminsPage';
import RolesPage from '@/pages/system/RolesPage';
import SystemLogsPage from '@/pages/system/LogsPage';
import SettingsPage from '@/pages/system/SettingsPage';
import DictsPage from '@/pages/system/DictsPage';
import TemplatesPage from '@/pages/system/TemplatesPage';

// 看板依赖 ECharts（体积较大），按路由懒加载，避免拖慢登录页首屏
const DashboardPage = lazy(() => import('@/pages/DashboardPage'));

function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="页面加载中"
      className="flex min-h-[52vh] flex-col items-center justify-center gap-3 text-sm text-ink-500"
    >
      <Spinner size="lg" className="text-brand-500" />
      <span>页面加载中…</span>
    </div>
  );
}

function guard(permission: string, element: ReactElement) {
  return <RequirePermission permission={permission}>{element}</RequirePermission>;
}

function lazyPage(element: ReactElement) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>;
}

/**
 * 后台路由表（React Router 7 data router）。
 *
 * - `/login` 公开；已登录访问时由 LoginPage 自行跳转 `/dashboard`
 * - 其余路由位于 RequireAuth → AdminLayout 内，按权限码做路由级兜底守卫
 * - 菜单可见性由后端 `admin.menus` 决定，本表只负责 URL → 页面与权限映射
 */
export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/dashboard" replace /> },
          {
            path: 'dashboard',
            element: guard('report:dashboard', lazyPage(<DashboardPage />)),
          },

          // 商品管理
          { path: 'products/list', element: guard('product:list', <ProductListPage />) },
          { path: 'products/hot-keywords', element: guard('product:hot_keyword', <HotKeywordsPage />) },
          { path: 'products/edit', element: guard('product:create', <ProductEditPage />) },
          { path: 'products/edit/:id', element: guard('product:update', <ProductEditPage />) },
          { path: 'products/categories', element: guard('category:view', <CategoriesPage />) },
          { path: 'products/brands', element: guard('brand:view', <BrandsPage />) },
          { path: 'products/attributes', element: guard('attribute:view', <AttributesPage />) },
          { path: 'products/specs', element: guard('spec:manage', <SpecsPage />) },
          { path: 'products/reviews', element: guard('review:view', <ReviewsPage />) },

          // 客服工单
          { path: 'csc/tickets', element: guard('csc:ticket', <TicketListPage />) },
          { path: 'csc/tickets/:ticketNo', element: guard('csc:ticket', <TicketDetailPage />) },
          { path: 'csc/canned', element: guard('csc:canned', <CannedRepliesPage />) },

          // 库存管理
          { path: 'inventory/stocks', element: guard('inventory:view', <StocksPage />) },
          { path: 'inventory/logs', element: guard('inventory:log', <InventoryLogsPage />) },
          {
            path: 'inventory/stocktakes',
            element: guard('inventory:stocktake', <StocktakesPage />),
          },
          { path: 'inventory/orders', element: guard('inventory:order', <StockOrdersPage />) },

          // 订单管理
          { path: 'orders/list', element: guard('order:view', <OrderListPage />) },
          { path: 'orders/:no', element: guard('order:view', <OrderDetailPage />) },

          // 售后管理
          {
            path: 'after-sales/list',
            element: guard('aftersale:view', <AfterSaleListPage />),
          },
          {
            path: 'after-sales/:no',
            element: guard('aftersale:view', <AfterSaleDetailPage />),
          },

          // 营销管理
          { path: 'marketing/coupons', element: guard('coupon:view', <CouponsPage />) },
          { path: 'marketing/activities', element: guard('activity:view', <ActivitiesPage />) },
          { path: 'marketing/stats', element: guard('marketing:stats', <MarketingStatsPage />) },

          // 会员管理
          { path: 'members', element: guard('member:view', <MemberListPage />) },
          { path: 'members/tags', element: guard('member:tag', <MemberTagsPage />) },
          { path: 'members/:id', element: guard('member:view', <MemberDetailPage />) },

          // 内容管理
          { path: 'content/floors', element: guard('content:floor', <FloorsPage />) },
          { path: 'content/banners', element: guard('content:banner', <BannersPage />) },
          { path: 'content/topics', element: guard('content:topic', <TopicsPage />) },
          {
            path: 'content/announcements',
            element: guard('content:announcement', <AnnouncementsPage />),
          },
          { path: 'content/help', element: guard('content:help', <HelpPage />) },

          // 财务对账
          { path: 'finance/payments', element: guard('finance:payment', <PaymentsPage />) },
          { path: 'finance/refunds', element: guard('finance:refund', <RefundsPage />) },
          {
            path: 'finance/reconciliation',
            element: guard('finance:bill', <ReconciliationPage />),
          },
          { path: 'finance/invoices', element: guard('finance:invoice', <InvoicesPage />) },
          { path: 'finance/summary', element: guard('finance:summary', <SummaryPage />) },

          // 数据报表
          { path: 'reports/products', element: guard('report:product', <ProductRankPage />) },
          {
            path: 'reports/inventory',
            element: guard('report:inventory', <InventoryReportPage />),
          },
          { path: 'reports/traffic', element: guard('report:traffic', <TrafficReportPage />) },

          // 系统管理
          { path: 'system/admins', element: guard('system:admin', <AdminsPage />) },
          { path: 'system/roles', element: guard('system:role', <RolesPage />) },
          { path: 'system/logs', element: guard('system:log', <SystemLogsPage />) },
          { path: 'system/settings', element: guard('system:setting', <SettingsPage />) },
          { path: 'system/dicts', element: guard('system:dict', <DictsPage />) },
          {
            path: 'system/templates',
            element: guard('system:template', <TemplatesPage />),
          },

          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);

export default router;
