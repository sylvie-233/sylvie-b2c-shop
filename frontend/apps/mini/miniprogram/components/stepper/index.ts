Component({
  properties: {
    value: { type: Number, value: 1 },
    min: { type: Number, value: 1 },
    max: { type: Number, value: 99 },
    disabled: { type: Boolean, value: false },
    size: { type: String, value: 'md' },
  },

  methods: {
    clamp(next: number): number {
      const min = Math.max(1, Number(this.data.min) || 1);
      const max = Math.max(min, Number(this.data.max) || 99);
      const int = Number.isFinite(next) ? Math.trunc(next) : min;
      return Math.min(max, Math.max(min, int));
    },

    emit(next: number) {
      const value = this.clamp(next);
      if (value !== this.data.value) {
        this.triggerEvent('change', { value });
      }
    },

    onMinus() {
      if (this.data.disabled) return;
      this.emit(this.data.value - 1);
    },

    onPlus() {
      if (this.data.disabled) return;
      this.emit(this.data.value + 1);
    },

    onInputBlur(e: WechatMiniprogram.InputBlur) {
      if (this.data.disabled) return;
      const raw = Number(e.detail.value);
      const next = Number.isFinite(raw) && raw > 0 ? raw : this.data.value;
      const value = this.clamp(next);
      if (value !== this.data.value) {
        this.triggerEvent('change', { value });
      } else if (String(this.data.value) !== e.detail.value) {
        this.setData({ value });
      }
    },
  },
});
