import { Button, Card, Icon } from '@sylvie/ui';

export interface QueryErrorStateProps {
  title: string;
  message: string;
  code?: number;
  onRetry: () => void;
  retrying?: boolean;
}

/** 报表域通用查询错误态：说明原因、展示业务码并提供重试。 */
export function QueryErrorState({
  title,
  message,
  code,
  onRetry,
  retrying = false,
}: QueryErrorStateProps) {
  return (
    <Card className="p-8">
      <div className="flex flex-col items-center justify-center py-10 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-50 text-danger-600">
          <Icon name="alert-circle" size={26} />
        </span>
        <h2 className="mt-4 text-base font-semibold text-ink-900">{title}</h2>
        <p className="mt-1.5 max-w-md text-sm leading-6 text-ink-500">{message}</p>
        {code !== undefined ? (
          <p className="mt-2 font-mono text-xs text-ink-400">错误码：{code}</p>
        ) : null}
        <Button
          className="mt-5"
          leftIcon={<Icon name="refresh" size={15} />}
          loading={retrying}
          onClick={onRetry}
        >
          重试
        </Button>
      </div>
    </Card>
  );
}

export default QueryErrorState;
