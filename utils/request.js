const config = require('../config')
const { getToken } = require('./auth')

function request({ url, method = 'GET', data }) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.baseUrl + url,
      method,
      data,
      header: {
        'content-type': 'application/json',
        Authorization: getToken() ? `Bearer ${getToken()}` : ''
      },
      success(res) {
        const body = res.data || {}
        if (res.statusCode >= 200 && res.statusCode < 300 && body.code === 0) {
          resolve(body.data)
          return
        }
        const message = body.message || '请求失败'
        wx.showToast({ title: message, icon: 'none' })
        reject(body)
      },
      fail() {
        wx.showToast({ title: '连不上后端，请确认服务已启动', icon: 'none' })
        reject(new Error('network'))
      }
    })
  })
}

module.exports = {
  request
}
