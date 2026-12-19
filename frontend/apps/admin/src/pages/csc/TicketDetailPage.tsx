import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useParams } from 'react-router';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Empty,
  FormField,
  Icon,
  Select,
  Skeleton,
  StatusBadge,
  Tag,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';

type AdminTicketDetailDto = components['schemas']['AdminTicketDetailDto'];
type AssigneeDto = components['schemas']['AssigneeDto'];
type PageCannedReplyDto = components['schemas']['PageCannedReplyDto'];

const STATUS_META: Record<number, { label: string; tone: 'warning' | 'info' | 'success' | 'neutral'; color: string }> = {
  0: { label: '待分配', tone: 'warning', color: '#d97706' },
  1: { label: '处理中', tone: 'info', color: '#2563eb' },
  2: { label: '已回复', tone: 'success', color: '#059669' },
  3: { label: '已关闭', tone: 'neutral', color: '#78716c' },
};

/** 工单详情：会话记录、分配处理人、内部备注、话术插入、站内信回复与关闭/重开。 */
export default function TicketDetailPage() {
  const { ticketNo = '' } = useParams<{ ticketNo: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canHandle = hasPerm('csc:ticket_handle');

  const [replyContent, setReplyContent] = useState('');
  const [internal, setInternal] = useState(false);
  const [closeAfter, setCloseAfter] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [assigneeId, setAssigneeId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<number | null>(null);

  const detailQuery = useQuery({
    queryKey: ['admin', 'tickets', 'detail', ticketNo],
    queryFn: () =>
      apiCall<AdminTicketDetailDto>(
        adminClient.GET('/api/admin/tickets/{ticketNo}', { params: { path: { ticketNo } } }),
      ),
    enabled: Boolean(ticketNo),
  });

  const assigneesQuery = useQuery({
    queryKey: ['admin', 'tickets', 'assignees'],
    queryFn: () => apiCall<AssigneeDto[]>(adminClient.GET('/api/admin/tickets/assignees')),
  });

  const cannedQuery = useQuery({
    queryKey: ['admin', 'canned-replies', 'options'],
    queryFn: () =>
      apiCall<PageCannedReplyDto>(
        adminClient.GET('/api/admin/canned-replies', { params: { query: { page: 1, size: 100 } } }),
      ),
    enabled: canHandle,
  });

  const detail = detailQuery.data;
  const ticket = detail?.ticket;

  useEffect(() => {
    if (ticket?.assigneeId) setAssigneeId(String(ticket.assigneeId));
  }, [ticket?.assigneeId]);

  const activeCanned = useMemo(
    () => (cannedQuery.data?.list ?? []).filter((item) => item.status === 1),
    [cannedQuery.data],
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'tickets'] });
  };

  const handleAssign = async () => {
    if (!ticket || !assigneeId) {
      toast.error('请选择处理人');
      return;
    }
    setAssigning(true);
    try {
      await apiCall<AdminTicketDetailDto>(
        adminClient.POST('/api/admin/tickets/{ticketNo}/assign', {
          params: { path: { ticketNo: ticket.ticketNo } },
          body: { assigneeId: Number(assigneeId) },
        }),
      );
      toast.success('已分配处理人');
      await refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, '分配失败'));
    } finally {
      setAssigning(false);
    }
  };

  const handleReply = async () => {
    if (!ticket) return;
    const content = replyContent.trim();
    if (!content) {
      toast.error('请输入回复内容');
      return;
    }
    setSubmitting(true);
    try {
      await apiCall<AdminTicketDetailDto>(
        adminClient.POST('/api/admin/tickets/{ticketNo}/reply', {
          params: { path: { ticketNo: ticket.ticketNo } },
          body: { content, internal, closeAfter },
        }),
      );
      toast.success(internal ? '内部备注已保存' : '回复已发送');
      setReplyContent('');
      setCloseAfter(false);
      await refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, '回复失败'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (status: number) => {
    if (!ticket) return;
    try {
      await apiCall<AdminTicketDetailDto>(
        adminClient.POST('/api/admin/tickets/{ticketNo}/status', {
          params: { path: { ticketNo: ticket.ticketNo } },
          body: { status, reason: '' },
        }),
      );
      toast.success(status === 3 ? '工单已关闭' : '工单已重新打开');
      await refresh();
    } catch (error) {
      toast.error(getErrorMessage(error, '操作失败'));
      throw error;
    }
  };

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !ticket) {
    return (
      <div className="space-y-5">
        <PageHeader title="工单详情" />
        <Card className="p-8 text-center">
          <p className="text-sm text-ink-500">
            {getErrorMessage(detailQuery.error, '工单加载失败或不存在')}
          </p>
          <Button className="mt-4" variant="outline" onClick={() => navigate('/csc/tickets')}>
            返回工单列表
          </Button>
        </Card>
      </div>
    );
  }

  const statusMeta = STATUS_META[ticket.status] ?? STATUS_META[0]!;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`工单 ${ticket.ticketNo}`}
        description={`${ticket.typeText} · 提交于 ${formatDateTime(ticket.createdAt)}`}
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="arrow-left" size={15} />}
              onClick={() => navigate('/csc/tickets')}
            >
              返回列表
            </Button>
            {canHandle && ticket.status !== 3 ? (
              <Button variant="outline" onClick={() => setConfirmStatus(3)}>
                关闭工单
              </Button>
            ) : null}
            {canHandle && ticket.status === 3 ? (
              <Button onClick={() => void handleStatusChange(1).catch(() => undefined)}>
                重新打开
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>会员问题</CardTitle>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge meta={statusMeta} />
                {ticket.priority > 0 ? (
                  <Tag tone="danger" variant="soft" size="sm">
                    {ticket.priorityText}优先级
                  </Tag>
                ) : null}
                {ticket.firstOverdue ? (
                  <Tag tone="danger" variant="soft" size="sm">
                    首次响应超时
                  </Tag>
                ) : null}
                {ticket.resolveOverdue ? (
                  <Tag tone="danger" variant="soft" size="sm">
                    解决时限超时
                  </Tag>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-xl bg-ink-50 p-4 text-sm leading-6 whitespace-pre-wrap text-ink-800">
                {ticket.description}
              </div>
              {ticket.images.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {ticket.images.map((url) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="h-20 w-20 overflow-hidden rounded-lg border border-ink-200"
                    >
                      <img src={url} alt="凭证" className="h-full w-full object-cover" />
                    </a>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>处理记录</CardTitle>
            </CardHeader>
            <CardContent>
              {detail?.logs.length ? (
                <ol className="space-y-3">
                  {detail.logs.map((log) => (
                    <li
                      key={log.id}
                      className={`rounded-xl border p-3.5 ${
                        log.isInternal
                          ? 'border-warning-200 bg-warning-50/60'
                          : log.operatorType === 1
                            ? 'border-brand-100 bg-brand-50/40'
                            : 'border-ink-200 bg-surface'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-400">
                        <span className="flex items-center gap-2">
                          <span className="font-medium text-ink-700">
                            {log.operatorName || (log.operatorType === 0 ? '会员' : '系统')}
                          </span>
                          <span>{log.actionText}</span>
                          {log.isInternal ? (
                            <Tag tone="warning" variant="soft" size="sm">
                              内部备注
                            </Tag>
                          ) : null}
                        </span>
                        <span>{formatDateTime(log.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-ink-800">
                        {log.content}
                      </p>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty title="暂无处理记录" />
              )}

              {canHandle && ticket.status !== 3 ? (
                <div className="mt-5 space-y-3 border-t border-ink-100 pt-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <FormField label="插入常用话术" className="max-w-xs">
                      <Select
                        value=""
                        options={[
                          { value: '', label: '选择话术模板' },
                          ...activeCanned.map((item) => ({
                            value: String(item.id),
                            label: `${item.category} · ${item.title}`,
                          })),
                        ]}
                        onChange={(event) => {
                          const picked = activeCanned.find(
                            (item) => String(item.id) === event.target.value,
                          );
                          if (!picked) return;
                          const filled = picked.content
                            .replaceAll('{orderNo}', ticket.orderNo || '（无）')
                            .replaceAll('{nickname}', ticket.userNickname || '会员');
                          setReplyContent(filled);
                          setInternal(false);
                        }}
                      />
                    </FormField>
                    <label className="flex items-center gap-2 text-sm text-ink-700">
                      <input
                        type="checkbox"
                        checked={internal}
                        onChange={(event) => setInternal(event.target.checked)}
                      />
                      内部备注（会员不可见）
                    </label>
                    {!internal ? (
                      <label className="flex items-center gap-2 text-sm text-ink-700">
                        <input
                          type="checkbox"
                          checked={closeAfter}
                          onChange={(event) => setCloseAfter(event.target.checked)}
                        />
                        回复后关闭工单
                      </label>
                    ) : null}
                  </div>
                  <Textarea
                    value={replyContent}
                    onChange={(event) => setReplyContent(event.target.value)}
                    rows={4}
                    maxLength={1000}
                    placeholder={internal ? '添加内部备注，仅客服可见...' : '输入回复内容，发送后将通知会员站内信...'}
                  />
                  <div className="flex justify-end">
                    <Button loading={submitting} onClick={() => void handleReply()}>
                      {internal ? '保存备注' : '发送回复'}
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>工单信息</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <InfoRow label="工单号" value={<span className="font-mono">{ticket.ticketNo}</span>} />
              <InfoRow label="类型" value={ticket.typeText} />
              <InfoRow label="优先级" value={ticket.priorityText} />
              <InfoRow label="提交会员" value={ticket.userNickname || `#${ticket.userId}`} />
              <InfoRow label="联系方式" value={ticket.contact || ticket.userMobile} />
              <InfoRow label="关联订单" value={ticket.orderNo || '—'} />
              <InfoRow label="首次回复" value={ticket.firstReplyAt ? formatDateTime(ticket.firstReplyAt) : '未回复'} />
              <InfoRow label="最近回复" value={ticket.lastReplyAt ? formatDateTime(ticket.lastReplyAt) : '—'} />
              <InfoRow label="关闭时间" value={ticket.closedAt ? formatDateTime(ticket.closedAt) : '—'} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>处理人</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {canHandle ? (
                <>
                  <Select
                    value={assigneeId}
                    options={[
                      { value: '', label: '选择客服' },
                      ...(assigneesQuery.data ?? []).map((item) => ({
                        value: String(item.id),
                        label: `${item.nickname || item.username}（${item.username}）`,
                      })),
                    ]}
                    onChange={(event) => setAssigneeId(event.target.value)}
                    disabled={ticket.status === 3}
                  />
                  <Button
                    className="w-full"
                    variant="outline"
                    loading={assigning}
                    disabled={ticket.status === 3}
                    onClick={() => void handleAssign()}
                  >
                    保存处理人
                  </Button>
                </>
              ) : (
                <p className="text-sm text-ink-600">{ticket.assigneeName || '未分配'}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmStatus !== null}
        onClose={() => setConfirmStatus(null)}
        tone="danger"
        title="确认关闭工单？"
        description="关闭后会员无法继续在该工单追问，可随时重新打开。"
        confirmText="关闭工单"
        onConfirm={() => handleStatusChange(confirmStatus ?? 3)}
      />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-ink-500">{label}</span>
      <span className="min-w-0 text-right break-all text-ink-800">{value}</span>
    </div>
  );
}
