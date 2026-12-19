import type { ReactNode } from 'react';
import type { components } from '@sylvie/api-client';
import { Button, Drawer, Icon, StatusBadge, Tag, useToast } from '@sylvie/ui';
import { formatDateTimeOrDash, LOG_RESULT_MAP, textOrDash } from './systemMeta';

type OperationLogDto = components['schemas']['OperationLogDto'];

export interface LogDetailDrawerProps {
  log: OperationLogDto | null;
  onClose: () => void;
}

function DetailItem({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="mt-1 text-sm leading-6 break-words text-ink-800">{children}</dd>
    </div>
  );
}

/** 操作日志详情抽屉：展示摘要、失败原因、Trace ID、对象 ID 与 User-Agent 等完整字段。 */
export function LogDetailDrawer({ log, onClose }: LogDetailDrawerProps) {
  const toast = useToast();

  const handleCopyTrace = async () => {
    if (!log?.traceId) return;
    try {
      await navigator.clipboard.writeText(log.traceId);
      toast.success('Trace ID 已复制');
    } catch {
      toast.error('复制失败，请手动选择文本复制');
    }
  };

  const failed = log?.result === 1;

  return (
    <Drawer
      open={log !== null}
      onClose={onClose}
      title="操作日志详情"
      description={
        log
          ? `日志 #${log.id} · ${formatDateTimeOrDash(log.createdAt, true)}`
          : undefined
      }
      size="lg"
      footer={
        <Button variant="outline" size="md" onClick={onClose}>
          关闭
        </Button>
      }
    >
      {log ? (
        <div className="space-y-5">
          {failed ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm leading-6 text-danger-700"
            >
              <Icon name="x-circle" size={18} className="mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">操作执行失败</p>
                <p className="mt-0.5 break-words">{textOrDash(log.errorMsg)}</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2.5 rounded-xl border border-success-200 bg-success-50 px-4 py-3 text-sm text-success-700">
              <Icon name="check-circle" size={18} className="shrink-0" />
              <span>操作执行成功，耗时 {log.durationMs} ms</span>
            </div>
          )}

          <section aria-label="基本信息">
            <h3 className="text-sm font-semibold text-ink-900">基本信息</h3>
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-4 rounded-xl border border-ink-200 bg-ink-50/40 p-4 sm:grid-cols-2">
              <DetailItem label="操作时间">
                {formatDateTimeOrDash(log.createdAt, true)}
              </DetailItem>
              <DetailItem label="操作管理员">
                <span className="font-medium text-ink-900">{textOrDash(log.adminName)}</span>
                <span className="ml-1.5 font-mono text-xs text-ink-400">#{log.adminId}</span>
              </DetailItem>
              <DetailItem label="业务模块">
                <Tag tone="neutral" size="sm">
                  {textOrDash(log.module)}
                </Tag>
              </DetailItem>
              <DetailItem label="操作动作">{textOrDash(log.action)}</DetailItem>
              <DetailItem label="操作结果">
                <StatusBadge map={LOG_RESULT_MAP} value={log.result} size="sm" />
              </DetailItem>
              <DetailItem label="耗时">
                <span className="tabular-nums">{log.durationMs} ms</span>
              </DetailItem>
              <DetailItem label="对象 ID">
                {log.objectId ? (
                  <span className="font-mono text-xs text-ink-700">{log.objectId}</span>
                ) : (
                  <span className="text-ink-400">—</span>
                )}
              </DetailItem>
              <DetailItem label="来源 IP">
                <span className="font-mono text-xs text-ink-700">{textOrDash(log.ip)}</span>
              </DetailItem>
            </dl>
          </section>

          <section aria-label="请求信息">
            <h3 className="text-sm font-semibold text-ink-900">请求信息</h3>
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-ink-200 bg-surface px-4 py-3">
              <Tag tone="info" size="sm">
                {log.method || '—'}
              </Tag>
              <code className="min-w-0 flex-1 font-mono text-xs leading-5 break-all text-ink-700">
                {textOrDash(log.path)}
              </code>
            </div>
          </section>

          <section aria-label="操作摘要">
            <h3 className="text-sm font-semibold text-ink-900">操作摘要</h3>
            <div className="mt-3 rounded-xl border border-ink-200 bg-surface px-4 py-3 text-sm leading-6 break-words whitespace-pre-wrap text-ink-700">
              {log.summary ? log.summary : <span className="text-ink-400">—</span>}
            </div>
          </section>

          <section aria-label="失败原因">
            <h3 className="text-sm font-semibold text-ink-900">失败原因</h3>
            <div
              className={`mt-3 rounded-xl border px-4 py-3 text-sm leading-6 break-words whitespace-pre-wrap ${
                log.errorMsg
                  ? 'border-danger-200 bg-danger-50/70 text-danger-700'
                  : 'border-ink-200 bg-surface text-ink-400'
              }`}
            >
              {log.errorMsg ? log.errorMsg : '—'}
            </div>
          </section>

          <section aria-label="追踪信息">
            <h3 className="text-sm font-semibold text-ink-900">追踪信息</h3>
            <dl className="mt-3 space-y-4 rounded-xl border border-ink-200 bg-ink-50/40 p-4">
              <DetailItem label="Trace ID">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="min-w-0 font-mono text-xs break-all text-ink-700">
                    {log.traceId || '—'}
                  </code>
                  {log.traceId ? (
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Icon name="copy" size={13} />}
                      onClick={() => void handleCopyTrace()}
                    >
                      复制
                    </Button>
                  ) : null}
                </div>
              </DetailItem>
              <DetailItem label="User-Agent">
                <span className="block font-mono text-xs leading-5 break-all text-ink-600">
                  {log.userAgent || '—'}
                </span>
              </DetailItem>
            </dl>
          </section>
        </div>
      ) : null}
    </Drawer>
  );
}

export default LogDetailDrawer;
