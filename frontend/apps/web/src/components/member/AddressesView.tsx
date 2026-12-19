'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiCall } from '@sylvie/api-client';
import { cn, type Tone } from '@sylvie/shared';
import {
  Button,
  ConfirmDialog,
  Icon,
  Skeleton,
  Tag,
  useToast,
} from '@sylvie/ui';
import { EmptyBlock } from '@/components/common/EmptyBlock';
import { getErrorMessage, portalClient } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { AddressFormModal, type AddressDto, type AddressSaveRequest } from './AddressFormModal';
import { MemberPageHeader, MemberQueryError } from './ui';

const ADDRESS_LIMIT = 20;

function getTagTone(tag: string): Tone {
  switch (tag.trim()) {
    case '家':
      return 'brand';
    case '公司':
      return 'info';
    case '学校':
      return 'warning';
    default:
      return 'neutral';
  }
}

function fullAddress(address: AddressDto): string {
  return [address.province, address.city, address.district]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .concat(address.detailAddress.trim())
    .join(' ');
}

function AddressListSkeleton() {
  return (
    <div className="grid gap-3.5 md:grid-cols-2">
      {[0, 1, 2, 3].map((item) => (
        <div
          key={item}
          className="rounded-2xl border border-ink-200/70 bg-surface p-4 shadow-xs sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-5 w-14" radius="full" />
          </div>
          <Skeleton className="mt-3 h-4 w-32" />
          <Skeleton className="mt-2.5 h-4 w-full" />
          <Skeleton className="mt-2 h-4 w-3/4" />
          <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-3">
            <Skeleton className="h-8 w-24" radius="xl" />
            <div className="flex gap-2">
              <Skeleton className="h-8 w-16" radius="xl" />
              <Skeleton className="h-8 w-16" radius="xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AddressesView() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const addressesQuery = useQuery({
    queryKey: queryKeys.memberAddresses,
    queryFn: () => apiCall(portalClient.GET('/api/portal/member/addresses')),
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<AddressDto | null>(null);
  const [deletingAddress, setDeletingAddress] = useState<AddressDto | null>(null);
  const [defaultingId, setDefaultingId] = useState<number | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: AddressSaveRequest) =>
      apiCall(portalClient.POST('/api/portal/member/addresses', { body: payload })),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: AddressSaveRequest }) =>
      apiCall(
        portalClient.PUT('/api/portal/member/addresses/{id}', {
          params: { path: { id } },
          body: payload,
        }),
      ),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiCall(
        portalClient.DELETE('/api/portal/member/addresses/{id}', {
          params: { path: { id } },
        }),
      ),
  });

  const defaultMutation = useMutation({
    mutationFn: (id: number) =>
      apiCall(
        portalClient.PUT('/api/portal/member/addresses/{id}/default', {
          params: { path: { id } },
        }),
      ),
  });

  const addresses = addressesQuery.data ?? [];
  const atLimit = addresses.length >= ADDRESS_LIMIT;

  const refreshAddresses = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.memberAddresses });
  };

  const openCreate = () => {
    if (atLimit) {
      toast.warning(`收货地址最多保存 ${ADDRESS_LIMIT} 条，请先删除不常用地址`);
      return;
    }
    setEditingAddress(null);
    setModalOpen(true);
  };

  const openEdit = (address: AddressDto) => {
    setEditingAddress(address);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingAddress(null);
  };

  const handleSave = async (payload: AddressSaveRequest) => {
    const editing = editingAddress;
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, payload });
    } else {
      await createMutation.mutateAsync(payload);
    }
    await refreshAddresses();
    closeModal();
    toast.success(editing ? '收货地址已更新' : '收货地址已添加');
  };

  const handleSetDefault = async (address: AddressDto) => {
    if (defaultingId !== null || address.isDefault) return;
    setDefaultingId(address.id);
    try {
      await defaultMutation.mutateAsync(address.id);
      await refreshAddresses();
      toast.success('已设为默认地址');
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setDefaultingId(null);
    }
  };

  const handleDelete = async () => {
    if (!deletingAddress) return;
    try {
      await deleteMutation.mutateAsync(deletingAddress.id);
      await refreshAddresses();
      toast.success('收货地址已删除');
    } catch (error) {
      const message = getErrorMessage(error);
      toast.error(message);
      throw error;
    }
  };

  return (
    <div className="space-y-5">
      <MemberPageHeader
        title="收货地址"
        description={`管理常用收货地址，最多可保存 ${ADDRESS_LIMIT} 条；下单时将默认使用默认地址`}
        action={
          <Button
            onClick={openCreate}
            disabled={atLimit || addressesQuery.isLoading}
            leftIcon={<Icon name="plus" size={16} />}
          >
            新增地址
          </Button>
        }
      />

      {!addressesQuery.isLoading && !addressesQuery.isError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-ink-500">
            已保存 <strong className="font-semibold text-ink-800">{addresses.length}</strong> /{' '}
            {ADDRESS_LIMIT} 条
          </span>
          {atLimit ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-warning-50 px-2.5 py-1 text-warning-700 ring-1 ring-warning-200">
              <Icon name="alert-circle" size={13} />
              已达上限，请先删除不常用地址后再新增
            </span>
          ) : null}
        </div>
      ) : null}

      {addressesQuery.isLoading ? (
        <AddressListSkeleton />
      ) : addressesQuery.isError ? (
        <MemberQueryError
          title="收货地址加载失败"
          message={getErrorMessage(addressesQuery.error)}
          onRetry={() => void addressesQuery.refetch()}
          retrying={addressesQuery.isFetching}
        />
      ) : addresses.length === 0 ? (
        <div className="rounded-2xl border border-ink-200/70 bg-surface shadow-xs">
          <EmptyBlock
            icon="map-pin"
            title="还没有收货地址"
            description="添加常用收货地址，下单时快速选择，省时又省心。"
            action={
              <Button onClick={openCreate} leftIcon={<Icon name="plus" size={16} />}>
                新增收货地址
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-3.5 md:grid-cols-2">
          {addresses.map((address) => {
            const isDefaulting = defaultingId === address.id;
            return (
              <li
                key={address.id}
                className={cn(
                  'flex flex-col rounded-2xl border bg-surface p-4 shadow-xs transition-colors sm:p-5',
                  address.isDefault
                    ? 'border-brand-300 ring-1 ring-brand-100'
                    : 'border-ink-200/70 hover:border-ink-300',
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-ink-900">{address.receiverName}</span>
                  <span className="font-mono text-xs text-ink-600 tabular-nums">
                    {address.receiverPhone}
                  </span>
                  {address.isDefault ? (
                    <Tag tone="brand" variant="soft" size="sm" icon="check">
                      默认
                    </Tag>
                  ) : null}
                  {address.tag ? (
                    <Tag tone={getTagTone(address.tag)} variant="soft" size="sm">
                      {address.tag}
                    </Tag>
                  ) : null}
                </div>

                <p className="mt-2.5 flex items-start gap-1.5 text-sm leading-6 text-ink-700">
                  <Icon name="map-pin" size={15} className="mt-1 shrink-0 text-ink-400" />
                  <span className="min-w-0 break-words">{fullAddress(address)}</span>
                </p>

                {address.postalCode ? (
                  <p className="mt-1 pl-[21px] text-xs text-ink-500">邮编：{address.postalCode}</p>
                ) : null}

                <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ink-100 pt-3.5">
                  <div>
                    {!address.isDefault ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={isDefaulting}
                        disabled={defaultingId !== null}
                        onClick={() => void handleSetDefault(address)}
                        leftIcon={
                          !isDefaulting ? (
                            <Icon name="check-circle" size={14} className="text-ink-400" />
                          ) : undefined
                        }
                      >
                        设为默认
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2 text-xs text-brand-600">
                        <Icon name="check-circle" size={14} />
                        当前默认地址
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => openEdit(address)}
                      leftIcon={<Icon name="edit" size={13} />}
                    >
                      编辑
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger-600 hover:bg-danger-50 hover:text-danger-700"
                      onClick={() => setDeletingAddress(address)}
                      leftIcon={<Icon name="trash" size={13} />}
                    >
                      删除
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <AddressFormModal
        key={modalOpen ? (editingAddress ? `edit-${editingAddress.id}` : 'create') : 'closed'}
        open={modalOpen}
        address={editingAddress}
        isFirstAddress={addresses.length === 0}
        onClose={closeModal}
        onSubmit={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deletingAddress)}
        onClose={() => setDeletingAddress(null)}
        onConfirm={handleDelete}
        title="确认删除该收货地址？"
        description="删除后不可恢复；若删除的是默认地址，系统会自动将最近更新的地址设为默认。"
        confirmText="确认删除"
        tone="danger"
        loading={deleteMutation.isPending}
      >
        {deletingAddress ? (
          <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-xs leading-5 text-ink-700">
            <p className="font-semibold text-ink-900">
              {deletingAddress.receiverName} · {deletingAddress.receiverPhone}
            </p>
            <p className="mt-1 break-words">{fullAddress(deletingAddress)}</p>
          </div>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}

export default AddressesView;
