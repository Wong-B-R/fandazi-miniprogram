const config = require('../config/index')
const TOKEN_KEY = 'fdz_auth_token'
let loginPending = null

function errorsByField(payload) {
  const fields = {}
  const aliases = { stallName: 'windowName', capacity: 'maxCount', paymentMethod: 'payType' }
  const errors = payload && payload.data && payload.data.errors
  if (Array.isArray(errors)) errors.forEach(item => { fields[aliases[item.field] || item.field] = item.message })
  return fields
}
function raw(options) {
  const opt = options || {}
  const method = opt.method || 'GET'
  const data = opt.data || {}
  const base = config.baseURL.replace(/\/$/, '')
  const parts = []
  if (method === 'GET') Object.keys(data).forEach(key => {
    const values = Array.isArray(data[key]) ? data[key] : [data[key]]
    values.forEach(value => { if (value !== undefined && value !== null && value !== '') parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(value)) })
  })
  const token = wx.getStorageSync(TOKEN_KEY)
  return new Promise((resolve, reject) => wx.request({
    url: base + opt.url + (parts.length ? '?' + parts.join('&') : ''),
    method,
    data: method === 'GET' ? undefined : data,
    header: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}, opt.header || {}),
    success(res) {
      const payload = res.data || {}
      if (res.statusCode >= 200 && res.statusCode < 300 && payload.code === 'OK') { resolve(payload.data); return }
      if (res.statusCode === 401) wx.removeStorageSync(TOKEN_KEY)
      const error = new Error(payload.message || '请求失败，请稍后重试')
      Object.assign(error, { status: res.statusCode, code: payload.code, fieldErrors: errorsByField(payload), traceId: payload.traceId })
      reject(error)
    },
    fail() { const error = new Error('网络连接失败，请检查后端地址'); error.code = 'NETWORK'; reject(error) }
  }))
}
function ensureAuth() {
  const local = /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(config.baseURL)
  const context = config.baseURL + (local && config.localDevUserId ? '#' + config.localDevUserId : '')
  if (wx.getStorageSync('fdz_auth_context') !== context) wx.removeStorageSync(TOKEN_KEY)
  if (wx.getStorageSync(TOKEN_KEY)) return Promise.resolve()
  if (loginPending) return loginPending
  const login = local && config.localDevUserId
    ? raw({ url: '/api/dev/token', data: { userId: config.localDevUserId } })
    : new Promise((resolve, reject) => wx.login({ success: resolve, fail: reject }))
      .then(result => raw({ url: '/api/auth/wechat/login', method: 'POST', data: { code: result.code } }))
  loginPending = login.then(result => { wx.setStorageSync(TOKEN_KEY, result.token); wx.setStorageSync('fdz_auth_context', context) }).finally(() => { loginPending = null })
  return loginPending
}
async function request(options) { await ensureAuth(); return raw(options) }
request.raw = raw
request.ensureAuth = ensureAuth
request.clearAuth = () => { wx.removeStorageSync(TOKEN_KEY) }
module.exports = request
