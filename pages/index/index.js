const { request } = require('../../utils/request')

Page({
  data: {
    helloText: '还没测过'
  },

  onPing() {
    request({ url: '/api/hello' })
      .then((data) => {
        this.setData({ helloText: data })
      })
      .catch(() => {
        this.setData({ helloText: '没连上，先开后端' })
      })
  },

  goSpin() {
    wx.switchTab({ url: '/pages/spin/spin' })
  },

  goParty() {
    wx.switchTab({ url: '/pages/party/party' })
  },

  goProfile() {
    wx.switchTab({ url: '/pages/profile/profile' })
  }
})
