const { getToken } = require('./utils/auth')

App({
  onLaunch() {
    const token = getToken()
    if (!token) {
      wx.reLaunch({ url: '/pages/login/login' })
    }
  }
})
