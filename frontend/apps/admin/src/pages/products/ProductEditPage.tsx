import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import { Button, Card, Icon, Skeleton } from '@sylvie/ui';
import { adminClient, apiCall, getApiErrorCode, getErrorMessage } from '@/lib/api';
import { PageHeader } from '@/components/PageHeader';
import { ProductEditForm } from './components/ProductEditForm';
import { QueryErrorCard } from './components/QueryFeedback';

function ProductEditSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite" aria-label="正在加载商品信息">
      <div className="space-y-2">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-4 w-80" />
      </div>
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index}>
          <div className="border-b border-ink-100 px-5 py-4">
            <Skeleton className="h-5 w-28" />
            <Skeleton className="mt-2 h-3 w-64" />
          </div>
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            {Array.from({ length: index === 0 ? 6 : 2 }).map((__, fieldIndex) => (
              <div key={fieldIndex} className="space-y-2">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-10 w-full" radius="xl" />
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}

/**
 * 商品新增/编辑页入口：
 * 负责解析路由参数、并行加载类目树 / 品牌 / 规格模板 / 商品详情，
 * 处理加载骨架与错误重试，再把完整数据交给表单组件。
 */
export default function ProductEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const isEdit = id !== undefined;
  const parsedId = isEdit ? Number(id) : null;
  const validId = !isEdit || (parsedId !== null && Number.isInteger(parsedId) && parsedId > 0);
  const productId = validId && parsedId !== null ? parsedId : null;

  const categoriesQuery = useQuery({
    queryKey: ['admin', 'categories', 'tree'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/categories/tree')),
    retry: 1,
  });

  const brandsQuery = useQuery({
    queryKey: ['admin', 'brands', 'options', 'all'],
    queryFn: () =>
      apiCall(adminClient.GET('/api/admin/brands', { params: { query: { page: 1, size: 100 } } })),
    retry: 1,
  });

  const templatesQuery = useQuery({
    queryKey: ['admin', 'spec-templates'],
    queryFn: () => apiCall(adminClient.GET('/api/admin/spec-templates')),
    retry: 1,
  });

  const productQuery = useQuery({
    queryKey: ['admin', 'products', 'detail', productId],
    queryFn: () => {
      if (productId === null) {
        return Promise.reject(new Error('商品 ID 不合法'));
      }
      return apiCall(
        adminClient.GET('/api/admin/products/{id}', { params: { path: { id: productId } } }),
      );
    },
    enabled: isEdit && validId && productId !== null,
    retry: 1,
  });

  const backToList = () => navigate('/products/list');

  const backButton = (
    <Button variant="outline" leftIcon={<Icon name="arrow-left" size={15} />} onClick={backToList}>
      返回商品列表
    </Button>
  );

  if (isEdit && !validId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="编辑商品"
          description="维护商品基础信息、规格 SKU、属性与图文详情"
          actions={backButton}
        />
        <Card className="p-8">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
              <Icon name="alert-circle" size={26} />
            </span>
            <h2 className="mt-4 text-base font-semibold text-ink-900">商品 ID 不合法</h2>
            <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">
              无法识别的商品 ID「{id ?? ''}」，请从商品列表重新进入编辑。
            </p>
            <div className="mt-5">{backButton}</div>
          </div>
        </Card>
      </div>
    );
  }

  const loading =
    categoriesQuery.isLoading ||
    brandsQuery.isLoading ||
    (isEdit && validId && productQuery.isLoading);

  const categoriesFailed = categoriesQuery.isError && !categoriesQuery.data;
  const brandsFailed = brandsQuery.isError && !brandsQuery.data;
  const productFailed = isEdit && validId && productQuery.isError && !productQuery.data;
  const fatalError = categoriesFailed || brandsFailed || productFailed;

  const retrying =
    categoriesQuery.isFetching || brandsQuery.isFetching || (isEdit && productQuery.isFetching);

  const handleRetry = () => {
    void Promise.allSettled([
      categoriesQuery.refetch(),
      brandsQuery.refetch(),
      ...(isEdit && validId && productId !== null ? [productQuery.refetch()] : []),
    ]);
  };

  if (loading) {
    return <ProductEditSkeleton />;
  }

  if (fatalError) {
    const title = productFailed
      ? '商品信息加载失败'
      : categoriesFailed
        ? '类目数据加载失败'
        : '品牌数据加载失败';
    const error = productFailed
      ? productQuery.error
      : categoriesFailed
        ? categoriesQuery.error
        : brandsQuery.error;
    return (
      <div className="space-y-5">
        <PageHeader
          title={isEdit ? '编辑商品' : '新增商品'}
          description="维护商品基础信息、规格 SKU、属性与图文详情"
          actions={backButton}
        />
        <QueryErrorCard
          title={title}
          message={getErrorMessage(error, '页面初始化数据加载失败，请稍后重试')}
          code={getApiErrorCode(error)}
          onRetry={handleRetry}
          retrying={retrying}
          actions={backButton}
        />
      </div>
    );
  }

  const product = isEdit ? (productQuery.data ?? null) : null;

  if (isEdit && !product) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="编辑商品"
          description="维护商品基础信息、规格 SKU、属性与图文详情"
          actions={backButton}
        />
        <QueryErrorCard
          title="商品信息加载失败"
          message="未获取到商品数据，请稍后重试"
          onRetry={() => void productQuery.refetch()}
          retrying={productQuery.isFetching}
          actions={backButton}
        />
      </div>
    );
  }

  return (
    <ProductEditForm
      key={isEdit ? `edit-${productId}` : 'create'}
      mode={isEdit ? 'edit' : 'create'}
      product={product}
      categories={categoriesQuery.data ?? []}
      brands={brandsQuery.data?.list ?? []}
      templates={templatesQuery.data ?? []}
      templatesLoading={templatesQuery.isLoading}
      templatesError={
        templatesQuery.isError
          ? getErrorMessage(templatesQuery.error, '规格模板加载失败')
          : null
      }
      onRetryTemplates={() => void templatesQuery.refetch()}
    />
  );
}
