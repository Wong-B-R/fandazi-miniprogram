Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    type: { type: String, value: 'empty' },
    title: { type: String, value: '暂时没有符合条件的饭局' },
    desc: { type: String, value: '换个时间或食堂，再找找饭搭子吧' },
    actionText: { type: String, value: '重置筛选' }
  },
  methods: {
    onAction: function () {
      this.triggerEvent('action')
    }
  }
})
