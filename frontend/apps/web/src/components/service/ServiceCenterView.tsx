'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { apiCall } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  ImageUpload,
  Input,
  Modal,
  Select,
  Skeleton,
  StatusBadge,
  Textarea,
  useToast,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import type { ApiSchemas } from '@/lib/api-types';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { PORTAL_IMAGE_ACCEPT, PORTAL_IMAGE_MAX_SIZE_MB, uploadPortalImage } from '@/lib/upload';
import { useAuthStore } from '@/stores/auth';

type CscConfigDto = ApiSchemas['CscConfigDto'];
type PortalTicketDto = ApiSchemas['PortalTicketDto'];
type PortalTicketDetailDto = ApiSchemas['PortalTicketDetailDto'];
type PagePortalTicketDto = ApiSchemas['PagePortalTicketDto'];

const TICKET_TYPES = [
  { value: 0, label: '投诉' },
  { value: 1, label: '咨询' },
  { value: 2, label: '建议' },
  { value: 3, label: '售后协助' },
];

const TYPE_TEXT: Record<number, string> = { 0: '投诉', 1: '咨询', 2: '建议', 3: '售后协助' };

const STATUS_META: Record<number, { label: string; tone: 'warning' | 'info' | 'success' | 'neutral'; color: string }> = {
  0: { label: '待分配', tone: 'warning', color: '#d97706' },
  1: { label: '处理中', tone: 'info', color: '#2563eb' },
  2: { label: '已回复', tone: 'success', color: '#059669' },
  3: { label: '已关闭', tone: 'neutral', color: '#78716c' },
};

export function ServiceCenterView() {
  const searchParams = useSearchParams();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mounted = typeof window !== 'undefined';
  const prefilledOrderNo = mounted ? (searchParams.get('orderNo') ?? '') : '';
  const accessToken = useAuthStore((state) => state.accessToken);
  const member = useAuthStore((state) => state.member);
  const isLoggedIn = Boolean(accessToken);

  const [type, setType] = useState('0');
  const [orderNo, setOrderNo] = useState(prefilledOrderNo);
  const [contact, setContact] = useState(member?.mobile ?? '');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<PortalTicketDto | null>(null);
  const [activeTicketNo, setActiveTicketNo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replying, setReplying] = useState(false);

  const configQuery = useQuery({
    queryKey: ['portal', 'csc', 'config'],
    queryFn: () => apiCall<CscConfigDto>(portalClient.GET('/api/portal/csc/config')),
    staleTime: 5 * 60 * 1000,
  });

  const ticketsQuery = useQuery({
    queryKey: ['portal', 'tickets'],
    queryFn: () =>
      apiCall<PagePortalTicketDto>(
        portalClient.GET('/api/portal/tickets', { params: { query: { page: 1, size: 20 } } }),
      ),
    enabled: isLoggedIn,
  });

  const detailQuery = useQuery({
    queryKey: queryKeys.ticketDetail(activeTicketNo ?? ''),
    queryFn: () =>
      apiCall<PortalTicketDetailDto>(
        portalClient.GET('/api/portal/tickets/{ticketNo}', {
          params: { path: { ticketNo: activeTicketNo ?? '' } },
        }),
      ),
    enabled: isLoggedIn && Boolean(activeTicketNo),
  });

  const config = configQuery.data;
  const tickets = ticketsQuery.data?.list ?? [];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    const nextErrors: Record<string, string> = {};
    const trimmedDescription = description.trim();
    if (trimmedDescription.length < 5) nextErrors.description = '请至少填写 5 个字的问题描述';
    if (trimmedDescription.length > 1000) nextErrors.description = '问题描述不能超过 1000 字';
    if (!isLoggedIn) nextErrors.auth = '请先登录后提交工单';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const created = await apiCall<PortalTicketDto>(
        portalClient.POST('/api/portal/tickets', {
          body: {
            type: Number(type),
            orderNo: orderNo.trim(),
            description: trimmedDescription,
            contact: contact.trim(),
            images,
          },
        }),
      );
      setCreatedTicket(created);
      setDescription('');
      setImages([]);
      toast.success(`工单 ${created.ticketNo} 已提交，客服会尽快处理`);
      await queryClient.invalidateQueries({ queryKey: ['portal', 'tickets'] });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (ticketNo: string) => {
    const content = replyText.trim();
    if (!content) {
      toast.error('请输入追问内容');
      return;
    }
    setReplying(true);
    try {
      await apiCall<PortalTicketDetailDto>(
        portalClient.POST('/api/portal/tickets/{ticketNo}/replies', {
          params: { path: { ticketNo } },
          body: { content, internal: false, closeAfter: false },
        }),
      );
      setReplyText('');
      toast.success('已发送');
      await queryClient.invalidateQueries({ queryKey: ['portal', 'tickets'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.ticketDetail(ticketNo) });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setReplying(false);
    }
  };

  const handleCloseTicket = async (ticketNo: string) => {
    setReplying(true);
    try {
      await apiCall<PortalTicketDetailDto>(
        portalClient.POST('/api/portal/tickets/{ticketNo}/close', {
          params: { path: { ticketNo } },
        }),
      );
      toast.success('工单已关闭');
      await queryClient.invalidateQueries({ queryKey: ['portal', 'tickets'] });
      await queryClient.invalidateQueries({ queryKey: queryKeys.ticketDetail(ticketNo) });
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setReplying(false);
    }
  };

  const activeDetail = detailQuery.data;
  const activeTicket = activeDetail?.ticket;

  return (
    <div className="shop-container py-6 pb-24 md:py-8 md:pb-12">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-ink-900">客服中心</h1>
        <p className="mt-1.5 text-sm text-ink-500">
          遇到问题可联系在线客服，或提交投诉与建议，我们会在 24 小时内回复。
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* 在线客服 */}
          <section className="rounded-2xl border border-ink-200 bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon name="headset" size={22} />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-ink-900">在线客服</h2>
                  <p className="mt-1 text-sm text-ink-500">
                    服务时间：{config?.serviceHours || '每日 9:00-22:00'}
                  </p>
                  {config?.servicePhone ? (
                    <p className="mt-0.5 text-sm text-ink-500">
                      客服电话：<span className="font-medium text-ink-800">{config.servicePhone}</span>
                    </p>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {config?.onlineServiceUrl ? (
                  <a
                    href={config.onlineServiceUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-medium text-white transition-colors hover:bg-brand-600"
                  >
                    <Icon name="external-link" size={15} />
                    进入在线客服
                  </a>
                ) : (
                  <span className="inline-flex h-9 items-center rounded-lg bg-ink-100 px-3.5 text-xs text-ink-500">
                    在线客服暂未配置，请电话联系或提交工单
                  </span>
                )}
                <Link
                  href="/help"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-ink-200 px-4 text-sm text-ink-700 transition-colors hover:bg-ink-50"
                >
                  <Icon name="book-open" size={15} />
                  帮助中心
                </Link>
              </div>
            </div>
          </section>

          {/* 投诉与建议 */}
          <section className="rounded-2xl border border-ink-200 bg-surface p-5 sm:p-6">
            <h2 className="text-base font-semibold text-ink-900">投诉与建议</h2>
            <p className="mt-1 text-sm text-ink-500">提交后自动生成工单，可在下方查看处理进度。</p>

            {createdTicket ? (
              <div className="mt-4 rounded-xl border border-success-200 bg-success-50/70 p-4">
                <p className="text-sm font-medium text-success-700">
                  工单已提交，编号 {createdTicket.ticketNo}
                </p>
                <p className="mt-1 text-xs text-success-700/80">
                  我们会尽快分配客服处理，回复将通过站内信通知您。
                </p>
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      setCreatedTicket(null);
                      setActiveTicketNo(createdTicket.ticketNo);
                    }}
                  >
                    查看工单
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setCreatedTicket(null)}>
                    继续提交
                  </Button>
                </div>
              </div>
            ) : (
              <form className="mt-4 space-y-4" onSubmit={handleSubmit} noValidate>
                {!isLoggedIn ? (
                  <div className="rounded-lg border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-sm text-warning-700">
                    提交工单需要登录，
                    <Link
                      href="/login?redirect=%2Fservice"
                      className="font-medium underline underline-offset-2"
                    >
                      去登录
                    </Link>
                  </div>
                ) : null}

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="问题类型" required>
                    <Select
                      value={type}
                      onChange={(event) => setType(event.target.value)}
                      options={TICKET_TYPES.map((item) => ({
                        value: String(item.value),
                        label: item.label,
                      }))}
                    />
                  </FormField>
                  <FormField label="关联订单号（选填）" error={errors.orderNo}>
                    <Input
                      value={orderNo}
                      onChange={(event) => setOrderNo(event.target.value)}
                      placeholder="如 2026121900000001"
                      maxLength={32}
                    />
                  </FormField>
                </div>

                <FormField label="联系方式" hint="便于客服回访，默认使用账号手机号">
                  <Input
                    value={contact}
                    onChange={(event) => setContact(event.target.value)}
                    placeholder="手机号或邮箱"
                    maxLength={64}
                  />
                </FormField>

                <FormField
                  label="问题描述"
                  required
                  error={errors.description}
                  hint={`${description.length}/1000`}
                >
                  <Textarea
                    value={description}
                    onChange={(event) => {
                      setDescription(event.target.value);
                      if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
                    }}
                    rows={5}
                    maxLength={1000}
                    placeholder="请描述遇到的问题、涉及的商品或订单信息"
                  />
                </FormField>

                <FormField label="凭证图片（选填，最多 5 张）" error={errors.images}>
                  <ImageUpload
                    value={images}
                    onChange={setImages}
                    upload={(file) => uploadPortalImage(file, 'ticket')}
                    accept={PORTAL_IMAGE_ACCEPT}
                    maxSizeMB={PORTAL_IMAGE_MAX_SIZE_MB}
                    max={5}
                    onError={(error) => toast.error(getErrorMessage(error))}
                    tip="支持 JPG/PNG/WebP，单张不超过 5MB"
                  />
                </FormField>

                {errors.auth ? (
                  <p className="text-sm text-danger-600">{errors.auth}</p>
                ) : null}

                <Button type="submit" loading={submitting} disabled={!isLoggedIn} size="lg">
                  提交工单
                </Button>
              </form>
            )}
          </section>
        </div>

        {/* 我的工单 */}
        <aside className="h-fit rounded-2xl border border-ink-200 bg-surface p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-ink-900">我的工单</h2>
            {isLoggedIn ? (
              <span className="text-xs text-ink-400">共 {ticketsQuery.data?.total ?? 0} 条</span>
            ) : null}
          </div>

          {!isLoggedIn ? (
            <div className="mt-4 rounded-xl bg-ink-50 p-4 text-sm text-ink-500">
              登录后可查看已提交的工单及客服回复。
              <div className="mt-3">
                <Link
                  href="/login?redirect=%2Fservice"
                  className="text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  去登录 →
                </Link>
              </div>
            </div>
          ) : ticketsQuery.isLoading ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : ticketsQuery.isError ? (
            <div className="mt-4 rounded-xl bg-ink-50 p-4 text-sm text-ink-500">
              {getErrorMessage(ticketsQuery.error)}
              <button
                type="button"
                className="ml-2 text-brand-600"
                onClick={() => void ticketsQuery.refetch()}
              >
                重试
              </button>
            </div>
          ) : tickets.length === 0 ? (
            <div className="mt-4 rounded-xl bg-ink-50 p-4 text-sm text-ink-500">
              暂无工单记录，有问题可在左侧提交。
            </div>
          ) : (
            <ul className="mt-4 space-y-2.5">
              {tickets.map((ticket) => {
                const meta = STATUS_META[ticket.status] ?? STATUS_META[0]!;
                return (
                  <li key={ticket.ticketNo}>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTicketNo(ticket.ticketNo);
                        setReplyText('');
                      }}
                      className="w-full rounded-xl border border-ink-200 p-3 text-left transition-colors hover:border-ink-300 hover:bg-ink-50/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-ink-900">
                          {TYPE_TEXT[ticket.type] ?? '工单'}
                        </span>
                        <StatusBadge meta={meta} />
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-ink-500">
                        {ticket.description}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-400">
                        <span className="font-mono">{ticket.ticketNo}</span>
                        <span>{formatDateTime(ticket.createdAt)}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      <Modal
        open={Boolean(activeTicketNo)}
        onClose={() => setActiveTicketNo(null)}
        title={activeTicket ? `工单 ${activeTicket.ticketNo}` : '工单详情'}
        size="lg"
      >
        {detailQuery.isLoading || !activeTicket ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : detailQuery.isError ? (
          <div className="py-8 text-center text-sm text-ink-500">
            {getErrorMessage(detailQuery.error)}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge
                meta={STATUS_META[activeTicket.status] ?? STATUS_META[0]!}
                size="md"
              />
              <span className="text-ink-500">{TYPE_TEXT[activeTicket.type] ?? '工单'}</span>
              {activeTicket.orderNo ? (
                <span className="text-ink-500">订单号 {activeTicket.orderNo}</span>
              ) : null}
              <span className="text-ink-400">{formatDateTime(activeTicket.createdAt)}</span>
            </div>

            <div className="max-h-72 space-y-3 overflow-y-auto rounded-xl bg-ink-50/70 p-3.5">
              {(activeDetail?.logs ?? []).map((log) => (
                <div
                  key={log.id}
                  className={`rounded-xl p-3 ${
                    log.operatorType === 0
                      ? 'ml-6 bg-surface ring-1 ring-ink-200'
                      : 'mr-6 bg-brand-50/70 ring-1 ring-brand-100'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-ink-400">
                    <span>
                      {log.operatorName || (log.operatorType === 0 ? '我' : '客服')} ·{' '}
                      {log.actionText}
                    </span>
                    <span>{formatDateTime(log.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-6 whitespace-pre-wrap text-ink-800">
                    {log.content}
                  </p>
                </div>
              ))}
            </div>

            {activeTicket.images.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {activeTicket.images.map((url) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="block h-16 w-16 overflow-hidden rounded-lg border border-ink-200"
                  >
                    <img src={url} alt="凭证" className="h-full w-full object-cover" />
                  </a>
                ))}
              </div>
            ) : null}

            {activeTicket.status !== 3 ? (
              <div className="space-y-2.5 border-t border-ink-100 pt-4">
                <Textarea
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="补充说明或追问客服..."
                />
                <div className="flex items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={replying}
                    onClick={() => void handleCloseTicket(activeTicket.ticketNo)}
                  >
                    问题已解决，关闭工单
                  </Button>
                  <Button
                    size="sm"
                    loading={replying}
                    onClick={() => void handleReply(activeTicket.ticketNo)}
                  >
                    发送消息
                  </Button>
                </div>
              </div>
            ) : (
              <p className="border-t border-ink-100 pt-4 text-center text-sm text-ink-400">
                工单已关闭
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export default ServiceCenterView;
