import { ensureLogin } from '../../../services/auth';
import {
  getErrorMessage,
  request,
  showError,
  showSuccess,
  showToast,
} from '../../../services/request';
import { isLoggedIn } from '../../../services/session';
import type { AddressDto, AddressSaveRequest } from '../../../types/api';
import { ROUTES } from '../../../utils/navigate';

const PHONE_PATTERN = /^1[3-9]\d{9}$/;
const POSTAL_PATTERN = /^\d{6}$/;
const DEFAULT_TAGS = ['家', '公司', '学校'];
const ADDRESS_SELECT_KEY = 'sylvie_selected_address_id';

let editingId = 0;
let fromSelect = false;
let loginPrompted = false;

Page({
  data: {
    needLogin: false,
    loading: false,
    error: '',
    submitting: false,
    receiverName: '',
    receiverPhone: '',
    province: '',
    city: '',
    district: '',
    regionText: '',
    detailAddress: '',
    postalCode: '',
    tag: '',
    tagOptions: DEFAULT_TAGS,
    isDefault: false,
    errors: {} as Record<string, string>,
    formError: '',
  },

  onLoad(options: Record<string, string | undefined>) {
    loginPrompted = false;
    const id = Number(options?.id ?? 0);
    editingId = Number.isFinite(id) && id > 0 ? Math.trunc(id) : 0;
    fromSelect = options?.from === 'select';
    try {
      wx.setNavigationBarTitle({ title: editingId > 0 ? '编辑收货地址' : '新增收货地址' });
    } catch {
      // 忽略标题设置异常
    }
    if (!isLoggedIn()) {
      this.setData({ needLogin: true });
      return;
    }
    if (editingId > 0) {
      void this.loadAddress();
    } else {
      this.setData({ isDefault: true });
    }
  },

  onShow() {
    if (this.data.needLogin && isLoggedIn()) {
      this.setData({ needLogin: false });
      if (editingId > 0) void this.loadAddress();
    } else if (!isLoggedIn() && !loginPrompted) {
      loginPrompted = true;
      this.setData({ needLogin: true });
      ensureLogin();
    }
  },

  async loadAddress() {
    this.setData({ loading: true, error: '' });
    try {
      const list = await request<AddressDto[]>('/api/portal/member/addresses');
      const address = (list ?? []).find((item) => item.id === editingId);
      if (!address) {
        this.setData({ loading: false, error: '收货地址不存在' });
        return;
      }
      const region = [address.province ?? '', address.city ?? '', address.district ?? ''];
      const tagOptions =
        address.tag && !DEFAULT_TAGS.includes(address.tag)
          ? [...DEFAULT_TAGS, address.tag]
          : DEFAULT_TAGS;
      this.setData({
        loading: false,
        receiverName: address.receiverName ?? '',
        receiverPhone: address.receiverPhone ?? '',
        province: address.province ?? '',
        city: address.city ?? '',
        district: address.district ?? '',
        regionText: region.filter(Boolean).join(' '),
        detailAddress: address.detailAddress ?? '',
        postalCode: address.postalCode ?? '',
        tag: address.tag ?? '',
        tagOptions,
        isDefault: Boolean(address.isDefault),
      });
    } catch (error) {
      this.setData({ loading: false, error: getErrorMessage(error) });
    }
  },

  onGoLogin() {
    ensureLogin();
  },

  onRetry() {
    if (editingId > 0) void this.loadAddress();
  },

  clearError(field: string) {
    const errors = { ...(this.data.errors as Record<string, string>) };
    if (errors[field]) {
      delete errors[field];
      this.setData({ errors });
    }
    if (this.data.formError) this.setData({ formError: '' });
  },

  setField(field: string, value: string) {
    this.setData({ [field]: value });
    this.clearError(field);
  },

  onNameInput(e: WechatMiniprogram.Input) {
    this.setField('receiverName', e.detail.value ?? '');
  },

  onPhoneInput(e: WechatMiniprogram.Input) {
    this.setField('receiverPhone', (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 11));
  },

  onRegionChange(e: WechatMiniprogram.PickerChange) {
    const region = (e.detail.value ?? []) as string[];
    const [province = '', city = '', district = ''] = region;
    this.setData({
      province,
      city,
      district,
      regionText: region.filter(Boolean).join(' '),
      errors: { ...(this.data.errors as Record<string, string>), province: '', city: '', district: '' },
    });
    this.clearError('province');
  },

  onDetailInput(e: WechatMiniprogram.Input) {
    this.setField('detailAddress', e.detail.value ?? '');
  },

  onPostalInput(e: WechatMiniprogram.Input) {
    this.setField('postalCode', (e.detail.value ?? '').replace(/[^\d]/g, '').slice(0, 6));
  },

  onTagTap(e: WechatMiniprogram.TouchEvent) {
    const tag = String(e.currentTarget.dataset.tag ?? '');
    this.setData({ tag: this.data.tag === tag ? '' : tag });
    this.clearError('tag');
  },

  onDefaultToggle() {
    this.setData({ isDefault: !this.data.isDefault });
  },

  validate(): { errors: Record<string, string>; first: string } {
    const errors: Record<string, string> = {};
    const name = String(this.data.receiverName ?? '').trim();
    if (!name) errors.receiverName = '请输入收货人姓名';
    else if (name.length > 32) errors.receiverName = '姓名不能超过 32 个字符';

    const phone = String(this.data.receiverPhone ?? '').trim();
    if (!phone) errors.receiverPhone = '请输入手机号';
    else if (!PHONE_PATTERN.test(phone)) errors.receiverPhone = '请输入正确的 11 位手机号';

    const province = String(this.data.province ?? '').trim();
    const city = String(this.data.city ?? '').trim();
    const district = String(this.data.district ?? '').trim();
    if (!province || !city || !district) errors.province = '请选择所在地区';

    const detail = String(this.data.detailAddress ?? '').trim();
    if (!detail) errors.detailAddress = '请输入详细地址';
    else if (detail.length < 5) errors.detailAddress = '详细地址至少 5 个字符';
    else if (detail.length > 100) errors.detailAddress = '详细地址不能超过 100 个字符';

    const postal = String(this.data.postalCode ?? '').trim();
    if (postal && !POSTAL_PATTERN.test(postal)) errors.postalCode = '邮政编码为 6 位数字';

    const tag = String(this.data.tag ?? '').trim();
    if (tag.length > 16) errors.tag = '地址标签不能超过 16 个字符';

    const first =
      errors.receiverName ??
      errors.receiverPhone ??
      errors.province ??
      errors.detailAddress ??
      errors.postalCode ??
      errors.tag ??
      '';
    return { errors, first };
  },

  async onSave() {
    if (this.data.submitting) return;
    const { errors, first } = this.validate();
    if (first) {
      this.setData({ errors, formError: first });
      showToast(first);
      return;
    }
    const payload: AddressSaveRequest = {
      receiverName: String(this.data.receiverName).trim(),
      receiverPhone: String(this.data.receiverPhone).trim(),
      province: String(this.data.province).trim(),
      city: String(this.data.city).trim(),
      district: String(this.data.district).trim(),
      detailAddress: String(this.data.detailAddress).trim(),
      postalCode: String(this.data.postalCode ?? '').trim(),
      tag: String(this.data.tag ?? '').trim(),
      isDefault: Boolean(this.data.isDefault),
    };
    this.setData({ submitting: true, formError: '' });
    try {
      const saved = editingId > 0
        ? await request<AddressDto>(`/api/portal/member/addresses/${editingId}`, {
            method: 'PUT',
            data: payload,
          })
        : await request<AddressDto>('/api/portal/member/addresses', {
            method: 'POST',
            data: payload,
          });
      this.setData({ submitting: false });
      showSuccess('地址已保存');
      if (fromSelect && saved?.id) {
        wx.setStorageSync(ADDRESS_SELECT_KEY, saved.id);
      }
      setTimeout(() => {
        if (getCurrentPages().length > 1) wx.navigateBack();
        else wx.redirectTo({ url: ROUTES.addresses });
      }, 400);
    } catch (error) {
      const message = getErrorMessage(error);
      this.setData({ submitting: false, formError: message });
      showError(error);
    }
  },
});
