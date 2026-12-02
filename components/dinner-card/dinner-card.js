Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    item: { type: Object, value: {} }
  },
  methods: {
    onTap: function () {
      this.triggerEvent('tap', { id: this.data.item.id })
    }
  }
})
