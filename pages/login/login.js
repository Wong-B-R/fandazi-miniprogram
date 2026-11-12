const { setToken } = require('../../utils/auth')

Page({
  onLogin() {
    wx.showToast({
      title: '登录接口还没接，先用开发入口',
      icon: 'none'
    })
    setToken('dev-placeholder')
    wx.switchTab({ url: '/pages/index/index' })
  }
})
