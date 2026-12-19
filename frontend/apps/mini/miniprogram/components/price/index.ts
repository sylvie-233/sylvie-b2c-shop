import { formatMoney } from '../../utils/format';

Component({
  properties: {
    value: { type: String, value: '0.00' },
    size: { type: String, value: 'md' },
    tone: { type: String, value: 'brand' },
    symbol: { type: Boolean, value: true },
    /** 是否显示千分位 */
    thousands: { type: Boolean, value: true },
  },

  data: {
    intText: '0',
    decText: '00',
  },

  observers: {
    'value, thousands': function (value: string, thousands: boolean) {
      const text = formatMoney(value, {
        showSymbol: false,
        thousands: thousands !== false,
        decimals: 2,
      });
      const [intPart = '0', decPart = '00'] = text.split('.');
      this.setData({ intText: intPart, decText: decPart });
    },
  },
});
