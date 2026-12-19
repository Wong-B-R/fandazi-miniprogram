// 对应 local.py 的联调账号。演示登录与手机号无关。
const base = 'http://127.0.0.1:18080/api/'
const store = require('./store')

function request(path, token, data) {
  return new Promise((resolve, reject) => wx.request({
    url: base + path, method: data ? 'POST' : 'GET', data,
    header: token ? { Authorization: 'Bearer ' + token } : {},
    success({ data: body }) {
      if (body.code === 'OK') resolve(body.data)
      else reject(new Error(body.message || '请求失败'))
    },
    fail() { reject(new Error('请启动本地后端')) }
  }))
}

async function call(path, data) {
  const profile = store.read().profile
  const id = profile && profile.id === 'demo' ? 2 : 4
  const login = await request('dev/token?userId=' + id)
  return request('food/' + path, login.token, data)
}

function encode(path) {
  return new Promise((resolve, reject) => wx.compressImage({
    src: path, quality: 72, compressedWidth: 1080,
    success(res) {
      const raw = wx.getFileSystemManager().readFileSync(res.tempFilePath, 'base64')
      resolve('data:image/' + (raw.startsWith('iVBOR') ? 'png' : 'jpeg') + ';base64,' + raw)
    },
    fail() { reject(new Error('图片读取失败')) }
  }))
}

// 避免大图通过 setData 传递。
function photo(key, src) {
  if (!src) return ''
  const path = wx.env.USER_DATA_PATH + '/food-' + key + '.jpg'
  wx.getFileSystemManager().writeFileSync(path, src.split(',')[1], 'base64')
  return path
}

async function menu(personal = false) {
  const result = await call(personal ? 'my-reviews' : 'menu')
  const user = store.read().profile
  const hall = id => ({1:'lishan',2:'lab',3:'xinyuan'}[id] || String(id))
  return {
    halls: result.halls.map(h => ({ id: hall(h.id), name: h.name, cover: photo('hall'+h.id,h.cover) })),
    windows: result.windows.map(w => ({ id: String(w.id), hallId: hall(w.canteen_id), name: w.name, floor: '' })),
    dishes: result.dishes.map(d => ({ id: String(d.id), windowId: String(d.stall_id), name: d.name, photo: photo('dish'+d.id,d.photo) })),
    reviews: result.reviews.map(r => ({
      id: String(r.id), dishId: String(r.dish_id), userId: r.mine && user ? user.id : '',
      statusText: ({pending:'待审核',approved:'已通过',rejected:'已驳回',hidden:'已隐藏'})[r.state],
      reason: r.reason || '', available: !!result.dishes.find(d=>d.id===r.dish_id && d.enabled),
      author: r.nickname || '同学', stars: r.stars, text: r.content, createdAt: Number(r.created) * 1000,
      photos: JSON.parse(r.photos).map((p,i) => photo('review'+r.id+'-'+i,p))
    }))
  }
}

async function syncCampus() {
  const profile = store.read().profile
  if (!profile) return
  const { status, reason } = await call('campus/result')
  store.updateCampus(profile.id, ['unverified','pending','approved','rejected'][status], reason)
}

module.exports = { call, encode, menu, syncCampus }
