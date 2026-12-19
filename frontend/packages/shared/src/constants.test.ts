import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_TYPE,
  AFTER_SALE_STATUS,
  COUPON_TYPE,
  EXPRESS_COMPANIES,
  ORDER_STATUS,
  getAfterSaleStatusMeta,
  getExpressCompanyMeta,
  getOrderStatusMeta,
  getReviewRatingMeta,
} from './constants';

describe('business constants', () => {
  it('订单状态 label/tone/color 完整', () => {
    expect(ORDER_STATUS[0]).toMatchObject({ label: '待付款', tone: 'warning' });
    expect(ORDER_STATUS[5]).toMatchObject({ label: '售后中', tone: 'danger' });
    expect(getOrderStatusMeta(3)).toMatchObject({ label: '已完成', tone: 'success' });
    expect(getOrderStatusMeta(99)).toMatchObject({ label: '未知', tone: 'neutral' });
    expect(getOrderStatusMeta(undefined).label).toBe('未知');
  });

  it('售后/活动/优惠券/评价枚举完整', () => {
    expect(Object.keys(AFTER_SALE_STATUS)).toHaveLength(8);
    expect(getAfterSaleStatusMeta(4).label).toBe('换货发货');
    expect(getAfterSaleStatusMeta(7).label).toBe('已关闭');
    expect(ACTIVITY_TYPE[4].label).toBe('新人专享');
    expect(COUPON_TYPE[1].label).toBe('折扣券');
    expect(getReviewRatingMeta(5)).toMatchObject({ label: '非常满意', tone: 'success' });
  });

  it('快递公司预设', () => {
    expect(EXPRESS_COMPANIES.length).toBeGreaterThanOrEqual(10);
    expect(getExpressCompanyMeta('SF').label).toBe('顺丰速运');
    expect(getExpressCompanyMeta('UNKNOWN').label).toBe('UNKNOWN');
  });
});
