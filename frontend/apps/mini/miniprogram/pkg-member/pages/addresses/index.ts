import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { AddressDto } from '../../../types/api';
import { navigateTo, ROUTES } from '../../../utils/navigate';

interface AddressView extends AddressDto {
  fullAddress: string;
}

const ADDRESS_SELECT_KEY = 'sylvie_selected_address_id';
let loginPrompted = false;

function mapAddress(address: AddressDto): AddressView {
  return {
    ...address,
    fullAddress: `${address.province ?? ''}${address.city ?? ''}${address.district ?? ''}${address.detailAddress ?? ''}`,
  };
}

Page({
  data: {
    needLogin: false,
    loading: true,
    error: '',
    selectMode: false,
    selectedId: 0,
    addresses: [] as AddressView[],
    pendingId: 0,
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    const selectMode = options?.select === '1';
    const selectedId = Number(options?.selectedId ?? 0) || 0;
    this.setData({ selectMode, selectedId });
  },

  onShow() {
    if (!isLoggedIn()) {
      this.setData({ needLogin: true, loading: false });
      if (!loginPrompted) {
        loginPrompted = true;
        ensureLogin();
      }
      return;
    }
    if (this.data.needLogin) {
      this.setData({ needLogin: false });
    }
    void this.loadAddresses(this.data.addresses.length === 0);
  },

  onPullDownRefresh() {
    if (!isLoggedIn()) {
      wx.stopPullDownRefresh();
      return;
    }
    void this.loadAddresses(false).finally(() => wx.stopPullDownRefresh());
  },

  async loadAddresses(showSkeleton: boolean) {
    if (showSkeleton) this.setData({ loading: true, error: '' });
    try {
      const list = await request<AddressDto[]>('/api/portal/member/addresses');
      this.setData({
        addresses: (list ?? []).map(mapAddress),
        loading: false,
        error: '',
      });
    } catch (error) {
      if (showSkeleton) {
        this.setData({ loading: false, error: getErrorMessage(error) });
      } else {
        showToast(getErrorMessage(error));
      }
    }
  },

  onRetry() {
    void this.loadAddresses(true);
  },

  onGoLogin() {
    ensureLogin();
  },

  onAdd() {
    const addresses = this.data.addresses as AddressView[];
    if (addresses.length >= 20) {
      showToast('最多保存 20 条收货地址');
      return;
    }
    if (this.data.selectMode && addresses.length === 0) {
      navigateTo(`${ROUTES.addressEdit}?from=select`);
    } else {
      navigateTo(ROUTES.addressEdit);
    }
  },

  onAddressTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    if (this.data.selectMode) {
      wx.setStorageSync(ADDRESS_SELECT_KEY, id);
      wx.navigateBack();
      return;
    }
    navigateTo(`${ROUTES.addressEdit}?id=${id}`);
  },

  onEditTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id) return;
    navigateTo(`${ROUTES.addressEdit}?id=${id}`);
  },

  async onDefaultTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id || this.data.pendingId) return;
    this.setData({ pendingId: id });
    try {
      await request<AddressDto>(`/api/portal/member/addresses/${id}/default`, { method: 'PUT' });
      showSuccess('已设为默认地址');
      await this.loadAddresses(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingId: 0 });
    }
  },

  async onDeleteTap(e: WechatMiniprogram.TouchEvent) {
    const id = Number(e.currentTarget.dataset.id ?? 0);
    if (!id || this.data.pendingId) return;
    const confirmed = await new Promise<boolean>((resolve) => {
      wx.showModal({
        title: '删除地址',
        content: '确定删除该收货地址吗？',
        confirmText: '删除',
        confirmColor: '#dc2626',
        success: (res) => resolve(Boolean(res.confirm)),
        fail: () => resolve(false),
      });
    });
    if (!confirmed) return;
    this.setData({ pendingId: id });
    try {
      await request<null>(`/api/portal/member/addresses/${id}`, { method: 'DELETE' });
      showSuccess('地址已删除');
      await this.loadAddresses(false);
    } catch (error) {
      showError(error);
    } finally {
      this.setData({ pendingId: 0 });
    }
  },
});
