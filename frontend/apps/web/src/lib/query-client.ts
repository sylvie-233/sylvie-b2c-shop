import { QueryClient } from '@tanstack/react-query';

/**
 * 应用 QueryClient 默认配置：30s 内视为新鲜，失败自动重试 1 次。
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

let activeQueryClient: QueryClient | null = null;

/** 由 Providers 注册浏览器端单例，供非 Hook 场景（如 mergeGuestCart）复用。 */
export function registerQueryClient(client: QueryClient): void {
  activeQueryClient = client;
}

export function getQueryClient(): QueryClient {
  if (!activeQueryClient) {
    activeQueryClient = createAppQueryClient();
  }
  return activeQueryClient;
}
