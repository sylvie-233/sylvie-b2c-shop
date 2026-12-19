import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  Empty,
  Icon,
  Skeleton,
  Tag,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { useAdminPerm } from '@/lib/permissions';
import { PageHeader } from '@/components/PageHeader';
import { QueryErrorState, StaleErrorBanner } from './components/Feedback';
import {
  SettingField,
  normalizeSettingValue,
  validateSettingValue,
} from './components/SettingField';
import { getSettingGroupMeta, SETTING_GROUP_ORDER } from './components/systemMeta';

type SettingItemDto = components['schemas']['SettingItemDto'];

interface SettingGroup {
  groupName: string;
  items: SettingItemDto[];
}

function buildDraftMap(items: SettingItemDto[]): Record<string, string> {
  const next: Record<string, string> = {};
  for (const item of items) next[item.key] = item.value;
  return next;
}

function SettingsSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="正在加载参数配置">
      {Array.from({ length: 3 }).map((_, groupIndex) => (
        <Card key={groupIndex}>
          <CardHeader>
            <div className="flex items-center gap-3">
              <Skeleton className="h-10 w-10" radius="xl" />
              <div className="space-y-2">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-3 w-52" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-6">
            {Array.from({ length: 3 }).map((_, rowIndex) => (
              <div
                key={rowIndex}
                className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(240px,340px)] lg:gap-6"
              >
                <div className="space-y-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-60" />
                  <Skeleton className="h-3 w-36" />
                </div>
                <Skeleton className="h-10 w-full" radius="xl" />
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPerm } = useAdminPerm();
  const canManage = hasPerm('system:setting');

  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [refreshConfirmOpen, setRefreshConfirmOpen] = useState(false);

  const settingsQuery = useQuery({
    queryKey: ['system', 'settings'],
    queryFn: () => apiCall<SettingItemDto[]>(adminClient.GET('/api/admin/settings')),
  });

  const settings = settingsQuery.data ?? [];

  // 首次加载 / 保存成功 / 刷新成功后，用服务端值重置草稿
  useEffect(() => {
    if (!settingsQuery.data) return;
    setDrafts(buildDraftMap(settingsQuery.data));
    setErrors({});
    setSaveError(null);
  }, [settingsQuery.data]);

  const getDraft = (item: SettingItemDto): string => drafts[item.key] ?? item.value;

  const changedItems = useMemo(() => {
    return (settingsQuery.data ?? []).filter((item) => {
      const draft = drafts[item.key];
      if (draft === undefined) return false;
      return normalizeSettingValue(item, draft) !== normalizeSettingValue(item, item.value);
    });
  }, [settingsQuery.data, drafts]);

  const changedKeys = useMemo(
    () => new Set(changedItems.map((item) => item.key)),
    [changedItems],
  );

  const groups = useMemo<SettingGroup[]>(() => {
    const map = new Map<string, SettingItemDto[]>();
    for (const item of settingsQuery.data ?? []) {
      const groupName = item.groupName || 'common';
      const list = map.get(groupName);
      if (list) list.push(item);
      else map.set(groupName, [item]);
    }
    const result: SettingGroup[] = [];
    const seen = new Set<string>();
    for (const groupName of SETTING_GROUP_ORDER) {
      const items = map.get(groupName);
      if (items) {
        result.push({ groupName, items });
        seen.add(groupName);
      }
    }
    for (const [groupName, items] of map) {
      if (!seen.has(groupName)) result.push({ groupName, items });
    }
    return result;
  }, [settingsQuery.data]);

  const changedCount = changedItems.length;
  const controlsDisabled = !canManage || saving;

  const handleFieldChange = (item: SettingItemDto, value: string) => {
    setDrafts((prev) => ({ ...prev, [item.key]: value }));
    setSaveError(null);
    const message = validateSettingValue(item, value);
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[item.key] = message;
      else delete next[item.key];
      return next;
    });
  };

  const handleResetChanges = () => {
    if (saving) return;
    setDrafts(buildDraftMap(settings));
    setErrors({});
    setSaveError(null);
    if (changedCount > 0) toast.info('已重置未保存的修改');
  };

  const doRefresh = async () => {
    const result = await settingsQuery.refetch();
    if (result.isSuccess) {
      toast.success('参数配置已刷新');
    } else {
      toast.error(getErrorMessage(result.error, '刷新失败，请稍后重试'));
    }
  };

  const handleRefresh = () => {
    if (changedCount > 0) {
      setRefreshConfirmOpen(true);
      return;
    }
    void doRefresh();
  };

  const handleSave = async () => {
    if (saving || !canManage) return;
    if (changedItems.length === 0) {
      toast.info('没有需要保存的修改');
      return;
    }

    const nextErrors: Record<string, string> = {};
    for (const item of changedItems) {
      const message = validateSettingValue(item, getDraft(item));
      if (message) nextErrors[item.key] = message;
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const message = '部分参数格式不正确，请修正标红的配置后再保存';
      toast.error(message);
      return;
    }

    const items = changedItems.map((item) => ({
      key: item.key,
      value: normalizeSettingValue(item, getDraft(item)),
    }));

    setSaving(true);
    setSaveError(null);
    setErrors({});
    try {
      const updated = await apiCall<SettingItemDto[]>(
        adminClient.PUT('/api/admin/settings', { body: { items } }),
      );
      queryClient.setQueryData(['system', 'settings'], updated);
      toast.success(`已保存 ${items.length} 项参数配置`);
    } catch (error) {
      const message = getErrorMessage(error, '保存参数失败，请稍后重试');
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="参数配置"
        description="维护交易、运费、积分、库存等业务参数；仅提交发生变更的配置项，保存后即时生效。"
        actions={
          <>
            <Button
              variant="outline"
              leftIcon={<Icon name="refresh" size={15} />}
              loading={settingsQuery.isFetching && !settingsQuery.isLoading}
              onClick={handleRefresh}
            >
              刷新
            </Button>
            <Button
              variant="outline"
              leftIcon={<Icon name="rotate-ccw" size={15} />}
              disabled={changedCount === 0 || saving || !canManage}
              onClick={handleResetChanges}
            >
              重置
            </Button>
            <Button
              leftIcon={<Icon name="check" size={15} />}
              loading={saving}
              disabled={changedCount === 0 || !canManage}
              onClick={() => void handleSave()}
            >
              保存修改{changedCount > 0 ? `（${changedCount}）` : ''}
            </Button>
          </>
        }
      />

      {!canManage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-ink-200 bg-ink-50 px-4 py-3 text-sm text-ink-600">
          <Icon name="info" size={16} className="mt-0.5 shrink-0 text-ink-400" />
          <span>当前账号没有参数配置修改权限，仅可查看参数内容。</span>
        </div>
      ) : null}

      {settingsQuery.isLoading ? (
        <SettingsSkeleton />
      ) : settingsQuery.isError && !settingsQuery.data ? (
        <QueryErrorState
          title="参数配置加载失败"
          message={getErrorMessage(settingsQuery.error, '无法获取系统参数，请稍后重试')}
          onRetry={() => void settingsQuery.refetch()}
          retrying={settingsQuery.isFetching}
        />
      ) : (
        <>
          {settingsQuery.isError ? (
            <StaleErrorBanner
              message={getErrorMessage(settingsQuery.error)}
              onRetry={() => void settingsQuery.refetch()}
              retrying={settingsQuery.isFetching}
            />
          ) : null}

          {saveError ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger-200 bg-danger-50 px-4 py-3 text-sm text-danger-700"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="alert-circle" size={16} className="shrink-0" />
                <span className="break-words">保存失败：{saveError}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                loading={saving}
                onClick={() => void handleSave()}
              >
                重试保存
              </Button>
            </div>
          ) : null}

          {changedCount > 0 ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning-200 bg-warning-50 px-4 py-3 text-sm text-warning-700"
            >
              <span className="flex min-w-0 items-center gap-2">
                <Icon name="info" size={16} className="shrink-0" />
                <span>
                  已修改 <span className="font-semibold">{changedCount}</span> 项参数，尚未保存；保存时仅提交变更项。
                </span>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={handleResetChanges}
                >
                  重置
                </Button>
                <Button
                  size="sm"
                  loading={saving}
                  disabled={!canManage}
                  onClick={() => void handleSave()}
                >
                  保存修改
                </Button>
              </div>
            </div>
          ) : null}

          {groups.length === 0 ? (
            <Card>
              <Empty
                icon="sliders"
                title="暂无系统参数"
                description="系统中还没有可配置的参数，请确认数据库种子数据已初始化"
                action={
                  <Button variant="outline" onClick={() => void settingsQuery.refetch()}>
                    重新加载
                  </Button>
                }
              />
            </Card>
          ) : (
            <div className="space-y-5">
              {groups.map((group) => {
                const meta = getSettingGroupMeta(group.groupName);
                const groupChanged = group.items.filter((item) => changedKeys.has(item.key)).length;
                return (
                  <Card key={group.groupName} className="overflow-hidden">
                    <CardHeader>
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                          <Icon name={meta.icon} size={19} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle>{meta.label}</CardTitle>
                            <Tag tone="neutral" size="sm">
                              {group.groupName}
                            </Tag>
                            {groupChanged > 0 ? (
                              <Tag tone="warning" size="sm" dot>
                                待保存 {groupChanged} 项
                              </Tag>
                            ) : null}
                          </div>
                          <CardDescription className="mt-1">
                            {meta.description} · 共 {group.items.length} 项参数
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="divide-y divide-ink-100 py-3">
                      {group.items.map((item) => (
                        <SettingField
                          key={item.key}
                          item={item}
                          value={getDraft(item)}
                          dirty={changedKeys.has(item.key)}
                          error={errors[item.key]}
                          disabled={controlsDisabled}
                          onChange={(value) => handleFieldChange(item, value)}
                        />
                      ))}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={refreshConfirmOpen}
        onClose={() => setRefreshConfirmOpen(false)}
        tone="warning"
        title="放弃未保存的修改并刷新？"
        description={`当前有 ${changedCount} 项修改尚未保存，刷新后将恢复为服务器上的最新值。`}
        confirmText="放弃并刷新"
        onConfirm={async () => {
          await doRefresh();
        }}
      />
    </div>
  );
}
