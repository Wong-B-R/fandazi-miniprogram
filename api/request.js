const config = require('../config/index')

/**
 * 统一请求封装：后端接口定稿后，config.useMock = false，页面代码不用改。
 * 约定后端返回 { code: 0, data: ... }，非 0 走 reject。
 */
function request(options) {
  const opt = options || {}
  return new Promise(function (resolve, reject) {
    wx.request({
      url: config.baseURL + opt.url,
      method: opt.method || 'GET',
      data: opt.data || {},
      header: Object.assign(
        { 'content-type': 'application/json' },
        wx.getStorageSync('token') ? { Authorization: 'Bearer ' + wx.getStorageSync('token') } : {},
        opt.header || {}
      ),
      success: function (res) {
        const body = res.data || {}
        if (res.statusCode >= 200 && res.statusCode < 300 && (body.code === 0 || body.code === undefined)) {
          resolve(body.data !== undefined ? body.data : body)
          return
        }
        reject({
          code: body.code || 'HTTP_' + res.statusCode,
          message: body.message || '请求失败，请稍后重试'
        })
      },
      fail: function () {
        reject({ code: 'NETWORK', message: '网络开小差了，请重试' })
      }
    })
  })
}

module.exports = request
