import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import { Button, Modal, Skeleton, Tag, useToast } from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';

type MemberTagDto = components['schemas']['MemberTagDto'];
type MemberTagBriefDto = components['schemas']['MemberTagBriefDto'];
type MemberAdminDto = components['schemas']['MemberAdminDto'];

export interface MemberTagsModalProps {
  member: { id: number; nickname?: string; tags?: MemberTagBriefDto[] };
  onClose: () => void;
}

/** 会员标签分配：仅手动标签可勾选，规则标签由系统按规则自动计算。 */
export function MemberTagsModal({ member, onClose }: MemberTagsModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<number[]>(
    () => (member.tags ?? []).filter((tag) => tag.ruleType === 0).map((tag) => tag.id),
  );
  const [saving, setSaving] = useState(false);

  const tagsQuery = useQuery({
    queryKey: ['admin', 'member-tags'],
    queryFn: () => apiCall<MemberTagDto[]>(adminClient.GET('/api/admin/member-tags')),
  });

  useEffect(() => {
    if (!tagsQuery.data) return;
    const manualIds = new Set(tagsQuery.data.filter((tag) => tag.ruleType === 0).map((tag) => tag.id));
    setSelected((prev) => prev.filter((id) => manualIds.has(id)));
  }, [tagsQuery.data]);

  const toggle = (id: number) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await apiCall<MemberAdminDto>(
        adminClient.PUT('/api/admin/members/{id}/tags', {
          params: { path: { id: member.id } },
          body: { tagIds: selected },
        }),
      );
      toast.success('会员标签已更新');
      await queryClient.invalidateQueries({ queryKey: ['admin', 'members'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'member-tags'] });
      onClose();
    } catch (error) {
      toast.error(getErrorMessage(error, '保存标签失败'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title={`调整标签 · ${member.nickname || `会员 #${member.id}`}`}
      description="标签可用于优惠券定向发放；规则标签由系统自动计算，无需手动选择"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            取消
          </Button>
          <Button loading={saving} onClick={() => void handleSave()}>
            保存
          </Button>
        </>
      }
    >
      {tagsQuery.isLoading ? (
        <div className="space-y-2.5">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : tagsQuery.isError ? (
        <div className="py-6 text-center text-sm text-ink-500">
          {getErrorMessage(tagsQuery.error, '标签加载失败')}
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
        <div className="space-y-3">
          {(tagsQuery.data ?? []).length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-500">暂未配置标签，请先在会员标签页创建。</p>
          ) : (
            (tagsQuery.data ?? []).map((tag) => {
              const isRule = tag.ruleType !== 0;
              const checked = selected.includes(tag.id);
              return (
                <label
                  key={tag.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                    isRule
                      ? 'cursor-not-allowed border-ink-100 bg-ink-50/60'
                      : checked
                        ? 'cursor-pointer border-brand-300 bg-brand-50/50'
                        : 'cursor-pointer border-ink-200 hover:border-ink-300'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={isRule ? false : checked}
                      disabled={isRule}
                      onChange={() => toggle(tag.id)}
                    />
                    <span className="truncate text-sm font-medium text-ink-800">{tag.name}</span>
                    <Tag tone={isRule ? 'warning' : 'brand'} variant="soft" size="sm">
                      {isRule ? `自动 · ${tag.ruleDays}天未下单` : '手动'}
                    </Tag>
                  </span>
                  <span className="shrink-0 text-xs text-ink-400">{tag.memberCount} 人</span>
                </label>
              );
            })
          )}
        </div>
      )}
    </Modal>
  );
}
