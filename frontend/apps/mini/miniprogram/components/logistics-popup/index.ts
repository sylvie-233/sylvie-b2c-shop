import { getErrorMessage, request, showToast } from '../../services/request';
import type { LogisticsResponse } from '../../types/api';
import { formatDateTime } from '../../utils/format';

interface TraceView {
  key: number;
  timeText: string;
  description: string;
  location: string;
}

interface LogisticsView {
  delivered: boolean;
  companyName: string;
  trackingNo: string;
  state: string;
  deliveredAtText: string;
  traces: TraceView[];
}

Component({
  properties: {
    visible: { type: Boolean, value: false },
    orderNo: { type: String, value: '' },
  },

  data: {
    loading: false,
    error: '',
    view: null as LogisticsView | null,
  },

  observers: {
    'visible, orderNo': function (visible: boolean, orderNo: string) {
      if (visible && orderNo) {
        void this.loadLogistics(orderNo);
      } else if (!visible) {
        this.setData({ loading: false, error: '', view: null });
      }
    },
  },

  methods: {
    async loadLogistics(orderNo: string) {
      this.setData({ loading: true, error: '', view: null });
      try {
        const data = await request<LogisticsResponse>(
          `/api/portal/orders/${encodeURIComponent(orderNo)}/logistics`,
        );
        if (!this.data.visible || this.data.orderNo !== orderNo) return;
        const view: LogisticsView = {
          delivered: Boolean(data.delivered),
          companyName: data.companyName || '快递公司',
          trackingNo: data.trackingNo || '',
          state: data.state || '',
          deliveredAtText: data.deliveredAt ? formatDateTime(data.deliveredAt) : '',
          traces: (data.traces ?? []).map((trace, index) => ({
            key: index,
            timeText: formatDateTime(trace.time),
            description: trace.description || '',
            location: trace.location || '',
          })),
        };
        this.setData({ loading: false, view });
      } catch (error) {
        if (!this.data.visible || this.data.orderNo !== orderNo) return;
        this.setData({ loading: false, error: getErrorMessage(error) });
      }
    },

    onRetry() {
      if (this.data.orderNo) void this.loadLogistics(this.data.orderNo);
    },

    onCopy() {
      const view = this.data.view as LogisticsView | null;
      if (!view?.trackingNo) return;
      wx.setClipboardData({
        data: view.trackingNo,
        success: () => showToast('运单号已复制'),
      });
    },

    onClose() {
      this.triggerEvent('close');
    },

    noop() {
      // 阻止点击弹层内容冒泡
    },
  },
});
