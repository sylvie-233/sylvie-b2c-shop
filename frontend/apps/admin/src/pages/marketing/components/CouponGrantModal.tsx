import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { components } from '@sylvie/api-client';
import {
  Button,
  FormField,
  Icon,
  Modal,
  Switch,
  Textarea,
  cn,
  useToast,
} from '@sylvie/ui';
import { adminClient, apiCall, getErrorMessage } from '@/lib/api';
import { FormErrorAlert } from './shared';

type CouponAdminDto = components['schemas']['CouponAdminDto'];
type CouponGrantRequest = components['schemas']['CouponGrantRequest'];
type CouponGrantResultDto = components['schemas']['CouponGrantResultDto'];
type MemberTagDto = components['schemas']['MemberTagDto'];

interface GrantErrors {
  targets?: string;
  mobiles?: string;
  userIds?: string;
}

function parseTokens(raw: string): string[] {
  return raw
    .split(/[\s,，;；、]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}

export interface CouponGrantModalProps {
  coupon: CouponAdminDto;
  onClose: () => void;
}

/** 优惠券定向发放弹窗：支持按手机号、会员 ID 或全部会员发放，并展示成功/跳过明细。 */
export function CouponGrantModal({ coupon, onClose }: CouponGrantModalProps) {
  const toast = useToast();
  const queryClient = useQueryClient();

  const [allUsers, setAllUsers] = useState(false);
  const [mobilesText, setMobilesText] = useState('');
  const [userIdsText, setUserIdsText] = useState('');
  const [tagIds, setTagIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<GrantErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<CouponGrantResultDto | null>(null);

  const tagsQuery = useQuery({
    queryKey: ['admin', 'member-tags'],
    queryFn: () => apiCall<MemberTagDto[]>(adminClient.GET('/api/admin/member-tags')),
    enabled: !allUsers,
  });

  const resetForAnother = () => {
    setAllUsers(false);
    setMobilesText('');
    setUserIdsText('');
    setTagIds([]);
    setErrors({});
    setFormError(null);
    setResult(null);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    let payload: CouponGrantRequest;
    if (allUsers) {
      payload = { allUsers: true };
      setErrors({});
    } else {
      const mobiles = Array.from(new Set(parseTokens(mobilesText)));
      const idTokens = parseTokens(userIdsText);
      const nextErrors: GrantErrors = {};

      if (mobiles.length === 0 && idTokens.length === 0 && tagIds.length === 0) {
        nextErrors.targets = '请至少填写手机号、会员 ID、选择会员标签，或开启「向全部会员发放」';
      }

      const invalidMobiles = mobiles.filter((mobile) => !/^1[3-9]\d{9}$/.test(mobile));
      if (invalidMobiles.length > 0) {
        nextErrors.mobiles = `以下手机号格式不正确：${invalidMobiles.slice(0, 5).join('、')}${
          invalidMobiles.length > 5 ? ` 等 ${invalidMobiles.length} 个` : ''
        }`;
      }

      const invalidIds = idTokens.filter(
        (token) => !/^[1-9]\d*$/.test(token) || !Number.isSafeInteger(Number(token)),
      );
      if (invalidIds.length > 0) {
        nextErrors.userIds = `以下会员 ID 不合法：${invalidIds.slice(0, 5).join('、')}${
          invalidIds.length > 5 ? ` 等 ${invalidIds.length} 个` : ''
        }`;
      }

      const userIds = Array.from(new Set(idTokens.map(Number))).filter(
        (id) => Number.isSafeInteger(id) && id > 0,
      );

      if (
        !nextErrors.mobiles &&
        !nextErrors.userIds &&
        mobiles.length + userIds.length > 2000
      ) {
        nextErrors.targets = '单次发放对象不能超过 2000 人，请分批发放';
      }

      if (Object.keys(nextErrors).length > 0) {
        setErrors(nextErrors);
        setFormError(null);
        return;
      }

      setErrors({});
      payload = { allUsers: false, mobiles, userIds, tagIds: tagIds.length > 0 ? tagIds : undefined };
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const data = await apiCall<CouponGrantResultDto>(
        adminClient.POST('/api/admin/coupons/{id}/grant', {
          params: { path: { id: coupon.id } },
          body: payload,
        }),
      );
      setResult(data);
      if (data.grantedCount > 0) {
        toast.success(`成功发放 ${data.grantedCount} 人，跳过 ${data.skippedCount} 人`);
      } else {
        toast.warning(`本次未发放成功，跳过 ${data.skippedCount} 人，请查看跳过明细`);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'coupons'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'coupon-records'] }),
      ]);
    } catch (error) {
      const message = getErrorMessage(error, '优惠券发放失败，请稍后重试');
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const totalLabel = coupon.totalCount === 0 ? '不限' : `${coupon.totalCount} 张`;

  return (
    <Modal
      open
      onClose={submitting ? () => undefined : onClose}
      closeOnOverlayClick={!submitting}
      closeOnEscape={!submitting}
      size="lg"
      title={`定向发放 · ${coupon.name}`}
      description={`券编号 ${coupon.couponNo} · 已领 ${coupon.receivedCount} 张 · 总量 ${totalLabel} · 每人限领 ${coupon.perUserLimit} 张`}
      footer={
        result ? (
          <>
            <Button variant="outline" onClick={onClose}>
              关闭
            </Button>
            <Button leftIcon={<Icon name="plus" size={15} />} onClick={resetForAnother}>
              继续发放
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose} disabled={submitting}>
              取消
            </Button>
            <Button
              type="submit"
              form="coupon-grant-form"
              loading={submitting}
              leftIcon={<Icon name="ticket" size={15} />}
            >
              确认发放
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-success-200 bg-success-50 px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-success-700">
              <Icon name="check-circle" size={18} />
              发放完成
            </div>
            <p className="mt-1 text-xs leading-5 text-success-700/85">
              已根据每人限领上限与券库存完成发放；被跳过的目标不会占用领取额度。
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-ink-200 bg-surface p-4">
              <p className="text-xs text-ink-500">成功发放</p>
              <p className="mt-1 text-2xl font-semibold text-ink-900">
                {result.grantedCount}
                <span className="ml-1 text-sm font-normal text-ink-500">人</span>
              </p>
            </div>
            <div className="rounded-xl border border-ink-200 bg-surface p-4">
              <p className="text-xs text-ink-500">跳过</p>
              <p
                className={cn(
                  'mt-1 text-2xl font-semibold',
                  result.skippedCount > 0 ? 'text-warning-600' : 'text-ink-900',
                )}
              >
                {result.skippedCount}
                <span className="ml-1 text-sm font-normal text-ink-500">人</span>
              </p>
            </div>
          </div>

          {result.skipped.length > 0 ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-ink-900">跳过明细</h3>
              <div className="max-h-60 overflow-y-auto rounded-xl border border-ink-200">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 bg-ink-50 text-xs text-ink-500">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        发放目标（手机号 / 会员 ID）
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        跳过原因
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink-100">
                    {result.skipped.map((item, index) => (
                      <tr key={`${item.target}-${index}`}>
                        <td className="px-3 py-2 font-mono text-xs break-all text-ink-700">
                          {item.target || '—'}
                        </td>
                        <td className="px-3 py-2 text-xs text-ink-600">{item.reason || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : result.skippedCount > 0 ? (
            <p className="text-xs text-ink-500">
              有 {result.skippedCount} 个目标被跳过，后端未返回跳过明细。
            </p>
          ) : (
            <p className="text-xs text-ink-500">全部目标均发放成功。</p>
          )}
        </div>
      ) : (
        <form id="coupon-grant-form" onSubmit={handleSubmit} noValidate className="space-y-4">
          {formError ? <FormErrorAlert message={formError} /> : null}
          {coupon.status !== 1 ? (
            <div
              role="alert"
              className="rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs leading-5 text-warning-700"
            >
              当前优惠券状态为「{coupon.status === 2 ? '已作废' : '停用'}」，发放时所有目标都会被跳过；请先启用优惠券。
            </div>
          ) : null}

          <div className="rounded-xl border border-ink-200/80 bg-ink-50/60 px-3.5 py-3">
            <p className="text-sm font-medium text-ink-900">{coupon.name}</p>
            <p className="mt-1 text-xs text-ink-500">
              总量 {totalLabel} · 已领 {coupon.receivedCount} 张 · 已用 {coupon.usedCount} 张 · 每人限领{' '}
              {coupon.perUserLimit} 张
            </p>
          </div>

          <div className="rounded-xl border border-ink-200 p-3.5">
            <Switch
              checked={allUsers}
              onCheckedChange={(checked) => {
                setAllUsers(checked);
                setErrors({});
                setFormError(null);
              }}
              label="向全部会员发放"
              description="向系统内全部会员逐一发放；单次上限 2000 人，超出请分批发放"
            />
          </div>

          {allUsers ? (
            <div className="rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 text-xs leading-5 text-warning-700">
              将向全部会员发放优惠券，达到每人限领上限或券已领完的会员会被自动跳过，请确认后再操作。
            </div>
          ) : (
            <div className="space-y-4">
              {errors.targets ? (
                <p role="alert" className="text-xs leading-4 text-danger-600">
                  {errors.targets}
                </p>
              ) : null}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField
                  label="手机号"
                  htmlFor="grant-mobiles"
                  error={errors.mobiles}
                  hint="每行一个，也支持逗号/空格分隔"
                >
                  <Textarea
                    id="grant-mobiles"
                    rows={5}
                    value={mobilesText}
                    invalid={Boolean(errors.mobiles)}
                    placeholder={'13800138000\n13900139000'}
                    className="font-mono text-xs leading-5"
                    onChange={(event) => {
                      setMobilesText(event.target.value);
                      setErrors((prev) => ({ ...prev, mobiles: undefined, targets: undefined }));
                    }}
                  />
                </FormField>
                <FormField
                  label="会员 ID"
                  htmlFor="grant-user-ids"
                  error={errors.userIds}
                  hint="每行一个，也支持逗号/空格分隔"
                >
                  <Textarea
                    id="grant-user-ids"
                    rows={5}
                    value={userIdsText}
                    invalid={Boolean(errors.userIds)}
                    placeholder={'1\n2'}
                    className="font-mono text-xs leading-5"
                    onChange={(event) => {
                      setUserIdsText(event.target.value);
                      setErrors((prev) => ({ ...prev, userIds: undefined, targets: undefined }));
                    }}
                  />
                </FormField>
              </div>
              <FormField label="按会员标签发放（选填）" hint="仅启用的标签参与发放；规则标签按当前满足规则的会员实时解析">
                {(tagsQuery.data ?? []).length === 0 ? (
                  <p className="text-xs text-ink-400">暂无可选标签，可先在「会员标签」中创建</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {(tagsQuery.data ?? [])
                      .filter((tag) => tag.status === 1)
                      .map((tag) => {
                        const checked = tagIds.includes(tag.id);
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() =>
                              setTagIds((prev) =>
                                prev.includes(tag.id)
                                  ? prev.filter((item) => item !== tag.id)
                                  : [...prev, tag.id],
                              )
                            }
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors',
                              checked
                                ? 'border-brand-400 bg-brand-50 text-brand-700'
                                : 'border-ink-200 bg-surface text-ink-600 hover:border-ink-300',
                            )}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: tag.color || '#57534e' }}
                            />
                            {tag.name}
                            <span className="text-ink-400">{tag.memberCount}人</span>
                          </button>
                        );
                      })}
                  </div>
                )}
              </FormField>
            </div>
          )}

          <p className="text-xs leading-5 text-ink-500">
            发放说明：会员不存在、已达每人限领上限或优惠券总量已领完的目标会被跳过，并在发放结果中展示跳过原因。
          </p>
        </form>
      )}
    </Modal>
  );
}

export default CouponGrantModal;
