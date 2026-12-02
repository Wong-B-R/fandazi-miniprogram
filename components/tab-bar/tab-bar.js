Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    active: { type: String, value: 'list' }
  },
  methods: {
    onTap: function (e) {
      const tab = e.currentTarget.dataset.tab
      if (tab === this.data.active) return
      this.triggerEvent('change', { tab: tab })
    }
  }
})
