interface IAppOption {
  globalData: {
    /** 从首页金刚区/运营位跳转分类页时携带的一级或二级类目 */
    pendingCategoryId: number | null;
    /** 最近一次同步的购物车角标数量 */
    cartCount: number;
    /** 是否在登录后自动继续结算（游客购物车点去结算触发） */
    pendingCheckout: boolean;
    /** 登录成功后需要继续打开的站内页面（如立即购买进入结算） */
    pendingRedirect: string | null;
  };
}
