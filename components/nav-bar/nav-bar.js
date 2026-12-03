Component({
  options: { multipleSlots: true, styleIsolation: 'apply-shared' },
  properties: {
    title: { type: String, value: '' },
    back: { type: Boolean, value: false },
    bg: { type: String, value: '#F4F8F7' }
  },
  data: {
    statusBarHeight: 20
  },
  lifetimes: {
    attached: function () {
      let info = {}
      try {
        info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      } catch (e) {
        info = { statusBarHeight: 20 }
      }
      this.setData({ statusBarHeight: info.statusBarHeight || 20 })
    }
  },
  methods: {
    onBack: function () {
      if (!this.data.back) return
      wx.navigateBack({
        fail: function () {
          wx.reLaunch({ url: '/pages/list/list' })
        }
      })
    }
  }
})
