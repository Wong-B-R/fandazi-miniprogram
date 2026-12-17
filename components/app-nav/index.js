const view = require('../../shared/view')

Component({
  properties: {
    title: { type: String, value: '饭搭子' },
    mode: { type: String, value: 'head' },
    active: { type: String, value: '' },
    brand: { type: Boolean, value: false }
  },
  data: { top: 22, bar: 52, tabs: [
    { key: 'home', label: '首页', icon: 'home' },
    { key: 'square', label: '饭局', icon: 'bowl' },
    { key: 'mine', label: '我的', icon: 'person' }
  ] },
  lifetimes: {
    attached() {
      if (this.properties.mode !== 'head') return
      const device = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const top = device.statusBarHeight || 0
      const capsule = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect()
      const bar = capsule && capsule.height && capsule.top >= top ? (capsule.top - top) * 2 + capsule.height : 52
      this.setData({ top, bar })
    }
  },
  methods: {
    back() {
      if (getCurrentPages().length > 1) wx.navigateBack()
      else view.tab(this.properties.active || 'home')
    },
    go(e) {
      const tab = e.currentTarget.dataset.tab
      if (tab !== this.properties.active || getCurrentPages().length > 1) view.tab(tab)
    }
  }
})
