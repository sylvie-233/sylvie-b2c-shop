Component({
  properties: {
    icon: { type: String, value: 'package' },
    title: { type: String, value: '暂无内容' },
    description: { type: String, value: '' },
    actionText: { type: String, value: '' },
    size: { type: String, value: 'lg' },
  },
  methods: {
    onAction() {
      this.triggerEvent('action');
    },
  },
});
