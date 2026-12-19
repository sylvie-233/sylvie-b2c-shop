import { useState, type FormEvent } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  Empty,
  FormField,
  Icon,
  Input,
  Modal,
  SearchInput,
  Select,
  StatusBadge,
  Tag,
  Textarea,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';

type CannedReplyDto = components['schemas']['CannedReplyDto'];
type PageCannedReplyDto = components['schemas']['PageCannedReplyDto'];

const STATUS_META = {
  0: { label: '停用', tone: 'neutral' as const, color: '#78716c' },
  1: { label: '启用', tone: 'success' as const, color: '#059669' },
};

interface CannedForm {
  id: number | null;
  category: string;
  title: string;
  content: string;
  sort: string;
  status: string;
}

const EMPTY_FORM: CannedForm = { id: null, category: '通用', title: '', content: '', sort: '0', status: '1' };

/** 客服话术库：分类维护常用话术，支持 {orderNo} / {nickname} 变量。 */
export default function CannedRepliesPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('csc:canned_manage');

  const [draft, setDraft] = useState({ keyword: '', category: '' });
  const [applied, setApplied] = useState({ keyword: '', category: '' });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [form, setForm] = useState<CannedForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CannedReplyDto | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin', 'canned-replies', 'list', applied, page, size],
    queryFn: () =>
      apiCall<PageCannedReplyDto>(
        adminClient.GET('/api/admin/canned-replies', {
          params: {
            query: {
              keyword: applied.keyword.trim() || undefined,
              category: applied.category.trim() || undefined,
              page,
              size,
            },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || saving) return;
    if (!form.title.trim()) {
      toast.error('请输入话术标题');
      return;
    }
    if (!form.content.trim()) {
      toast.error('请输入话术内容');
      return;
    }
    setSaving(true);
    try {
      const body = {
        category: form.category.trim() || '通用',
        title: form.title.trim(),
        content: form.content.trim(),
        sort: Number(form.sort) || 0,
        status: Number(form.status),
      };
      if (form.id) {
        await apiCall<CannedReplyDto>(
          adminClient.PUT('/api/admin/canned-replies/{id}', {
            params: { path: { id: form.id } },
            body,
          }),
        );
        toast.success('话术已更新');
      } else {
        await apiCall<CannedReplyDto>(
          adminClient.POST('/api/admin/canned-replies', { body }),
        );
        toast.success('话术已新增');
      }
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'canned-replies'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '保存话术失败'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/canned-replies/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success('话术已删除');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'canned-replies'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '删除失败'));
      throw error;
    }
  };

  const columns: DataTableColumn<CannedReplyDto>[] = [
    {
      key: 'title',
      title: '标题',
      width: 200,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-ink-900">{row.title}</p>
          {row.variables ? (
            <p className="mt-0.5 truncate font-mono text-[11px] text-ink-400">
              {'{'}
              {row.variables.split(',').join('} {')}
              {'}'}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'category',
      title: '分类',
      width: 100,
      render: (row) => (
        <Tag tone="neutral" variant="soft" size="sm">
          {row.category}
        </Tag>
      ),
    },
    {
      key: 'content',
      title: '话术内容',
      width: 360,
      render: (row) => (
        <p className="line-clamp-2 max-w-[360px] text-xs leading-5 text-ink-600" title={row.content}>
          {row.content}
        </p>
      ),
    },
    {
      key: 'sort',
      title: '排序',
      width: 70,
      align: 'center',
    },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={STATUS_META} value={row.status} size="sm" />,
    },
    {
      key: 'createdAt',
      title: '创建时间',
      width: 150,
      render: (row) => (
        <span className="text-xs whitespace-nowrap text-ink-600">
          {formatDateTime(row.createdAt)}
        </span>
      ),
    },
    {
      key: 'actions',
      title: '操作',
      width: 130,
      render: (row) =>
        canManage ? (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              onClick={() =>
                setForm({
                  id: row.id,
                  category: row.category,
                  title: row.title,
                  content: row.content,
                  sort: String(row.sort),
                  status: String(row.status),
                })
              }
            >
              编辑
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(row)}>
              删除
            </Button>
          </div>
        ) : (
          <span className="text-xs text-ink-400">仅查看</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="客服话术库"
        description="维护常用回复话术，支持分类与 {orderNo}、{nickname} 变量，工单回复时可直接插入"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={listQuery.isFetching}
              onClick={() => void listQuery.refetch()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button leftIcon={<Icon name="plus" size={15} />} onClick={() => setForm(EMPTY_FORM)}>
                新增话术
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={() => {
          setPage(1);
          setApplied({ ...draft });
        }}
        onReset={() => {
          setDraft({ keyword: '', category: '' });
          setApplied({ keyword: '', category: '' });
          setPage(1);
        }}
        loading={listQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="canned-keyword">
          <SearchInput
            id="canned-keyword"
            value={draft.keyword}
            onChange={(value) => setDraft((prev) => ({ ...prev, keyword: value }))}
            placeholder="话术标题或内容"
          />
        </FormField>
        <FormField label="分类" htmlFor="canned-category">
          <Input
            id="canned-category"
            value={draft.category}
            onChange={(event) => setDraft((prev) => ({ ...prev, category: event.target.value }))}
            placeholder="如 物流 / 退款 / 通用"
          />
        </FormField>
      </FilterBar>

      <Card className="p-4 sm:p-5">
        <DataTable
          title={listQuery.data ? `话术列表（共 ${listQuery.data.total} 条）` : '话术列表'}
          columns={columns}
          data={listQuery.data?.list ?? []}
          rowKey="id"
          loading={listQuery.isLoading}
          minWidth={1060}
          showColumnSettings
          columnStorageKey="admin-csc-canned-columns"
          pagination={{
            page,
            size,
            total: listQuery.data?.total ?? 0,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize && nextSize !== size ? 1 : nextPage);
              setSize(nextSize ?? size);
            },
            pageSizeOptions: [10, 20, 50],
          }}
          empty={
            <Empty
              icon="book-open"
              title="暂无话术"
              description="新增常用回复话术，提高工单处理效率"
            />
          }
        />
      </Card>

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? '编辑话术' : '新增话术'}
        size="lg"
      >
        {form ? (
          <form className="space-y-4" onSubmit={handleSave}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="标题" required>
                <Input
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  maxLength={64}
                  placeholder="如 发货时效说明"
                />
              </FormField>
              <FormField label="分类">
                <Input
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  maxLength={32}
                  placeholder="通用 / 物流 / 退款"
                />
              </FormField>
            </div>
            <FormField
              label="话术内容"
              required
              hint="支持变量 {orderNo}（订单号）与 {nickname}（会员昵称）"
            >
              <Textarea
                value={form.content}
                onChange={(event) => setForm({ ...form, content: event.target.value })}
                rows={5}
                maxLength={1000}
                placeholder="您好，{nickname}，您的订单 {orderNo} 正在加急处理中..."
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="排序">
                <Input
                  type="number"
                  min={0}
                  value={form.sort}
                  onChange={(event) => setForm({ ...form, sort: event.target.value })}
                />
              </FormField>
              <FormField label="状态">
                <Select
                  value={form.status}
                  options={[
                    { value: '1', label: '启用' },
                    { value: '0', label: '停用' },
                  ]}
                  onChange={(event) => setForm({ ...form, status: event.target.value })}
                />
              </FormField>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="outline" onClick={() => setForm(null)}>
                取消
              </Button>
              <Button type="submit" loading={saving}>
                保存
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        tone="danger"
        title="确认删除话术？"
        description={deleteTarget ? `删除后「${deleteTarget.title}」将不可在工单回复中插入。` : ''}
        confirmText="删除"
        onConfirm={handleDelete}
      />
    </div>
  );
}
