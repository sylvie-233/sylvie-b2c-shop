import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
  Select,
  StatusBadge,
  Tag,
  useToast,
  type DataTableColumn,
} from '@sylvie/ui';
import { formatDateTime } from '@sylvie/shared';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';

type MemberTagDto = components['schemas']['MemberTagDto'];

const STATUS_META = {
  0: { label: '停用', tone: 'neutral' as const, color: '#78716c' },
  1: { label: '启用', tone: 'success' as const, color: '#059669' },
};

interface TagForm {
  id: number | null;
  name: string;
  color: string;
  ruleType: string;
  ruleDays: string;
  sort: string;
  status: string;
  remark: string;
}

const EMPTY_FORM: TagForm = {
  id: null,
  name: '',
  color: '#2563eb',
  ruleType: '0',
  ruleDays: '30',
  sort: '0',
  status: '1',
  remark: '',
};

/** 会员标签管理：手动标签与规则标签（N 天未下单），用于会员分组与定向发券。 */
export default function MemberTagsPage() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('member:manage');

  const [form, setForm] = useState<TagForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MemberTagDto | null>(null);

  const tagsQuery = useQuery({
    queryKey: ['admin', 'member-tags'],
    queryFn: () => apiCall<MemberTagDto[]>(adminClient.GET('/api/admin/member-tags')),
  });

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || saving) return;
    if (!form.name.trim()) {
      toast.error('请输入标签名称');
      return;
    }
    if (form.ruleType === '1' && (!Number(form.ruleDays) || Number(form.ruleDays) < 1)) {
      toast.error('请填写有效的未下单天数');
      return;
    }
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        color: form.color.trim(),
        ruleType: Number(form.ruleType),
        ruleDays: form.ruleType === '1' ? Number(form.ruleDays) : 0,
        sort: Number(form.sort) || 0,
        status: Number(form.status),
        remark: form.remark.trim(),
      };
      if (form.id) {
        await apiCall<MemberTagDto>(
          adminClient.PUT('/api/admin/member-tags/{id}', {
            params: { path: { id: form.id } },
            body,
          }),
        );
        toast.success('标签已更新');
      } else {
        await apiCall<MemberTagDto>(adminClient.POST('/api/admin/member-tags', { body }));
        toast.success('标签已创建');
      }
      setForm(null);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'member-tags'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '保存标签失败'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiCall(
        adminClient.DELETE('/api/admin/member-tags/{id}', {
          params: { path: { id: deleteTarget.id } },
        }),
      );
      toast.success('标签已删除');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'member-tags'] });
    } catch (error) {
      toast.error(getErrorMessage(error, '删除标签失败'));
      throw error;
    }
  };

  const columns: DataTableColumn<MemberTagDto>[] = [
    {
      key: 'name',
      title: '标签',
      width: 190,
      render: (row) => (
        <span
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium text-white"
          style={{ backgroundColor: row.color || '#57534e' }}
        >
          {row.name}
        </span>
      ),
    },
    {
      key: 'ruleType',
      title: '类型 / 规则',
      width: 180,
      render: (row) =>
        row.ruleType === 0 ? (
          <Tag tone="brand" variant="soft" size="sm">
            手动标签
          </Tag>
        ) : (
          <Tag tone="warning" variant="soft" size="sm">
            近 {row.ruleDays} 天未下单
          </Tag>
        ),
    },
    {
      key: 'memberCount',
      title: '命中会员数',
      width: 120,
      align: 'right',
      render: (row) => (
        <span className="text-sm font-semibold text-ink-900 tabular-nums">{row.memberCount}</span>
      ),
    },
    {
      key: 'remark',
      title: '备注',
      width: 260,
      render: (row) => (
        <span className="block max-w-[260px] truncate text-xs text-ink-600" title={row.remark}>
          {row.remark || '—'}
        </span>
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
                  name: row.name,
                  color: row.color || '#2563eb',
                  ruleType: String(row.ruleType),
                  ruleDays: String(row.ruleDays || 30),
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
        title="会员标签"
        description="维护手动标签与规则标签（如 30 天未下单），用于会员分组与优惠券定向发放"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={tagsQuery.isFetching}
              onClick={() => void tagsQuery.refetch()}
            >
              刷新
            </Button>
            {canManage ? (
              <Button leftIcon={<Icon name="plus" size={15} />} onClick={() => setForm(EMPTY_FORM)}>
                新增标签
              </Button>
            ) : null}
          </>
        }
      />

      <Card className="p-4 sm:p-5">
        {tagsQuery.isError ? (
          <div className="py-10 text-center">
            <p className="text-sm text-ink-500">{getErrorMessage(tagsQuery.error, '标签加载失败')}</p>
            <Button
              className="mt-3"
              size="sm"
              variant="outline"
              onClick={() => void tagsQuery.refetch()}
            >
              重试
            </Button>
          </div>
        ) : (
          <DataTable
            title={tagsQuery.data ? `标签列表（共 ${tagsQuery.data.length} 个）` : '标签列表'}
            columns={columns}
            data={tagsQuery.data ?? []}
            rowKey="id"
            loading={tagsQuery.isLoading}
            minWidth={1020}
            showColumnSettings
            columnStorageKey="admin-member-tags-columns"
            empty={
              <Empty
                icon="tag"
                title="暂无标签"
                description="创建手动或规则标签，在会员详情中为会员打标，即可按标签定向发券"
              />
            }
          />
        )}
      </Card>

      <Modal
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? '编辑标签' : '新增标签'}
      >
        {form ? (
          <form className="space-y-4" onSubmit={handleSave}>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="标签名称" required hint="1-16 个字符，不可重名">
                <Input
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  maxLength={16}
                  placeholder="如 高活跃用户"
                />
              </FormField>
              <FormField label="标签颜色">
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.color || '#2563eb'}
                    onChange={(event) => setForm({ ...form, color: event.target.value })}
                    className="h-9 w-10 cursor-pointer rounded border border-ink-200 bg-surface p-1"
                    aria-label="标签颜色"
                  />
                  <Input
                    value={form.color}
                    onChange={(event) => setForm({ ...form, color: event.target.value })}
                    maxLength={16}
                    placeholder="#2563eb"
                  />
                </div>
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="标签类型">
                <Select
                  value={form.ruleType}
                  options={[
                    { value: '0', label: '手动标签（在会员详情中手动分配）' },
                    { value: '1', label: '规则标签（N 天未下单自动计算）' },
                  ]}
                  onChange={(event) => setForm({ ...form, ruleType: event.target.value })}
                />
              </FormField>
              {form.ruleType === '1' ? (
                <FormField label="未下单天数" required hint="近 N 天内没有下单记录的会员自动命中">
                  <Input
                    type="number"
                    min={1}
                    max={365}
                    value={form.ruleDays}
                    onChange={(event) => setForm({ ...form, ruleDays: event.target.value })}
                  />
                </FormField>
              ) : (
                <FormField label="排序">
                  <Input
                    type="number"
                    min={0}
                    value={form.sort}
                    onChange={(event) => setForm({ ...form, sort: event.target.value })}
                  />
                </FormField>
              )}
            </div>

            {form.ruleType === '1' ? (
              <FormField label="排序">
                <Input
                  type="number"
                  min={0}
                  value={form.sort}
                  onChange={(event) => setForm({ ...form, sort: event.target.value })}
                />
              </FormField>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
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
              <FormField label="备注">
                <Input
                  value={form.remark}
                  onChange={(event) => setForm({ ...form, remark: event.target.value })}
                  maxLength={255}
                  placeholder="用途说明（选填）"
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
        title="确认删除标签？"
        description={
          deleteTarget
            ? `删除「${deleteTarget.name}」后，会员与该标签的关联将一并移除，已发放的优惠券不受影响。`
            : ''
        }
        confirmText="删除"
        onConfirm={handleDelete}
      />
    </div>
  );
}
