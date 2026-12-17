// 限本地开发者工具。端口与后端 SERVER_PORT 一致。
const origin = 'http://127.0.0.1:18087/api'
const key = 'fandazi-http-token-v1'
let token = wx.getStorageSync(key) || ''
const loggedIn = () => !!token
function session(value) {
  token = value
  if (token) wx.setStorageSync(key, value)
  else wx.removeStorageSync(key)
}
function call(path, method = 'GET', data, filePath) {
  const auth = token
  return new Promise((resolve, reject) => {
    const options = {
      url: origin + path, timeout: 10000,
      header: auth ? { Authorization: 'Bearer ' + auth } : {},
      success(res) {
        if (token !== auth) return reject(Error('账号已切换'))
        let body = res.data
        if (typeof body === 'string') {
          try { body = JSON.parse(body) } catch (_) { return reject(Error('服务返回格式异常')) }
        }
        if (body && body.code === 'OK') return resolve(body.data)
        const error = Error(body && body.message || '请求失败 ' + res.statusCode)
        error.code = body && body.code
        if (res.statusCode === 401 && auth) { session(''); error.code = 'login' }
        console.warn(path, res.statusCode, error.code, body && body.traceId)
        reject(error)
      },
      fail(e) { console.warn(path, e.errMsg); reject(Error('未连接后端，请检查服务和端口 18087')) }
    }
    if (filePath) wx.uploadFile({ ...options, filePath, name: 'file', formData: data })
    else wx.request({ ...options, method, data })
  })
}
async function list(path) {
  const rows = []
  for (let page = 1; ; page++) {
    const data = await call(path + (path.includes('?') ? '&' : '?') + 'page=' + page)
    rows.push(...data.list)
    if (!data.hasMore) return rows
  }
}
async function upload(file, purpose) {
  return (await call('/food/images', 'POST', { purpose }, file)).objectKey
}
const cache = new Map()
function picture(id) {
  if (!id) return ''
  if (cache.has(id)) return cache.get(id)
  const auth = token
  return new Promise(resolve => wx.downloadFile({
    url: origin + '/food/images/' + encodeURIComponent(id),
    header: { Authorization: 'Bearer ' + auth },
    success(res) {
      if (res.statusCode !== 200 || auth !== token) return resolve('')
      cache.set(id, res.tempFilePath)
      resolve(res.tempFilePath)
    }, fail: () => resolve('')
  }))
}
module.exports = { loggedIn, session, call, list, upload, picture, clear: () => cache.clear() }
