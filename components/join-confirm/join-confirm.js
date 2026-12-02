Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    visible: { type: Boolean, value: false },
    dinner: { type: Object, value: {} },
    lastSeat: { type: Boolean, value: false },
    loading: { type: Boolean, value: false }
  },
  methods: {
    noop: function () {},
    onCancel: function () {
      if (this.data.loading) return
      this.triggerEvent('cancel')
    },
    onConfirm: function () {
      if (this.data.loading) return
      this.triggerEvent('confirm')
    }
  }
})
