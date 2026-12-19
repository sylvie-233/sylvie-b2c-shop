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
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { FilterBar } from '@/components/FilterBar';
import { PageHeader } from '@/components/PageHeader';

type HotKeywordDto = components['schemas']['HotKeywordDto'];
type PageHotKeywordDto = components['schemas']['PageHotKeywordDto'];

const STATUS_MAP = {
  0: { label: '停用', tone: 'neutral' as const, color: '#78716c' },
  1: { label: '启用', tone: 'success' as const, color: '#059669' },
};

interface HotForm {
  id: number | null;
  keyword: string;
  sort: string;
  status: string;
  remark: string;
}

const EMPTY_FORM: HotForm = { id: null, keyword: '', sort: '0', status: '1', remark: '' };

/** 搜索热词：后台配置前台热搜榜词，与近 7 天搜索量 Top 词合并展示。 */
export default function HotKeywordsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('product:hot_keyword');

  const [draftKeyword, setDraftKeyword] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [form, setForm] = useState<HotForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HotKeywordDto | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin', 'hot-keywords', keyword, page, size],
    queryFn: () =>
      apiCall<PageHotKeywordDto>(
        adminClient.GET('/api/admin/hot-keywords', {
          params: { query: { keyword: keyword || undefined, page, size } },
        }),
      ),
    placeholderData: keepPreviousData,
  });

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || saving) return;
    if (!form.keyword.trim()) {
      toast.error('请输入热词');
      return;
    }
    setSaving(true);
    try {
      const body = {
        keyword: form.keyword.trim(),
        sort: Number(form.sort) || 0,
        status: Number(form.status),
        remark: form.remark.trim(),
      };
      if (form.id) {
        await apiCall<HotKeywordDto>(
          adminClient.PUT('/api/admin/hot-keywords/{id}', {
            params: { path: { id: form.id } },
            body,
          }),
        );
        toast.success('热词已更新');
      } else {
        await apiCall<HotKeywordDto>(adminClient.POST('/api/admin/hot-keywords', { body }));
        toast.success('热词已新增');
      }
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'hot-keywords'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '保存热词失败'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/hot-keywords/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success('热词已删除');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'hot-keywords'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '删除热词失败'));
      throw error;
    }
  };

  const columns: DataTableColumn<HotKeywordDto>[] = [
    {
      key: 'keyword',
      title: '热词',
      width: 180,
      render: (row) => (
        <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-900">
          <Icon name="search" size={14} className="text-ink-400" />
          {row.keyword}
        </span>
      ),
    },
    {
      key: 'searchCount7d',
      title: '近 7 天搜索次数',
      width: 140,
      align: 'right',
      render: (row) => (
        <span className="text-sm text-ink-800 tabular-nums">{row.searchCount7d}</span>
      ),
    },
    { key: 'sort', title: '排序', width: 76, align: 'center' },
    {
      key: 'status',
      title: '状态',
      width: 84,
      render: (row) => <StatusBadge map={STATUS_MAP} value={row.status} size="sm" />,
    },
    {
      key: 'remark',
      title: '备注',
      width: 220,
      render: (row) => (
        <span className="block max-w-[220px] truncate text-xs text-ink-600" title={row.remark}>
          {row.remark || '—'}
        </span>
      ),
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
                  keyword: row.keyword,
                  sort: String(row.sort),
                  status: String(row.status),
                  remark: row.remark,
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
        title="搜索热词"
        description="配置前台搜索页热搜榜；配置词优先展示，其后由近 7 天搜索量 Top 词自动补全，每 2 小时刷新缓存"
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
                新增热词
              </Button>
            ) : null}
          </>
        }
      />

      <FilterBar
        onSearch={() => {
          setPage(1);
          setKeyword(draftKeyword.trim());
        }}
        onReset={() => {
          setDraftKeyword('');
          setKeyword('');
          setPage(1);
        }}
        loading={listQuery.isFetching}
      >
        <FormField label="关键词" htmlFor="hot-keyword-search">
          <SearchInput
            id="hot-keyword-search"
            value={draftKeyword}
            onChange={setDraftKeyword}
            placeholder="搜索热词"
          />
        </FormField>
      </FilterBar>

      <Card className="p-4 sm:p-5">
        <DataTable
          title={listQuery.data ? `热词列表（共 ${listQuery.data.total} 条）` : '热词列表'}
          columns={columns}
          data={listQuery.data?.list ?? []}
          rowKey="id"
          loading={listQuery.isLoading}
          minWidth={960}
          showColumnSettings
          columnStorageKey="admin-hot-keywords-columns"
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
              icon="search"
              title="暂无配置热词"
              description="不配置时前台热搜榜将根据近 7 天搜索量自动生成"
            />
          }
        />
      </Card>

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? '编辑热词' : '新增热词'}
      >
        {form ? (
          <form className="space-y-4" onSubmit={handleSave}>
            <FormField label="热词" required hint="1-32 个字符">
              <Input
                value={form.keyword}
                onChange={(event) => setForm({ ...form, keyword: event.target.value })}
                maxLength={32}
                placeholder="如 手机 / 耳机"
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="排序" hint="数值越小越靠前">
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
            <FormField label="备注">
              <Input
                value={form.remark}
                onChange={(event) => setForm({ ...form, remark: event.target.value })}
                maxLength={255}
                placeholder="备注（选填）"
              />
            </FormField>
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
        title="确认删除热词？"
        description={deleteTarget ? `删除后「${deleteTarget.keyword}」将不再置顶展示。` : ''}
        confirmText="删除"
        onConfirm={handleDelete}
      />
    </div>
  );
}
