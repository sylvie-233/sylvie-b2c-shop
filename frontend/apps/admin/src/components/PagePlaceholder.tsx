import { Card, Empty, Tag } from '@sylvie/ui';
import { PageHeader } from './PageHeader';

export interface PagePlaceholderProps {
  title: string;
  description?: string;
}

/**
 * 业务子页面占位组件（后续由各页面代理替换为真实实现）。
 * 保持与正式页面一致的 PageHeader + Card 结构，便于平滑替换。
 */
export function PagePlaceholder({ title, description }: PagePlaceholderProps) {
  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={description}
        actions={
          <Tag tone="brand" variant="soft" size="md" icon="clock">
            页面建设中
          </Tag>
        }
      />
      <Card>
        <Empty
          icon="sparkles"
          title="页面建设中"
          description="该功能页面正在开发中，后续将在此处提供完整的业务操作能力。"
        />
      </Card>
    </div>
  );
}

export default PagePlaceholder;
