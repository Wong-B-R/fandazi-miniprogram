const store = require('./store')
const time = require('./time')

const statusText = { open: '报名中', full: '报名已满', running: '进行中', ended: '已结束', cancelled: '已取消' }
const levels = [
  { id: 'low', name: '人少', summary: '约 5 分钟', detail: '大约 5 分钟内', tone: 'good' },
  { id: 'medium', name: '一般', summary: '约 10 分钟', detail: '大约 5–15 分钟', tone: 'warm' },
  { id: 'high', name: '较拥挤', summary: '约 15 分钟', detail: '预计 15 分钟以上', tone: 'alert' }
]

function windowView(state, w) {
  const hall = state.halls.find(h => h.id === w.hallId)
  return { ...w, hallName: hall ? hall.name : '', label: `${w.floor} · ${w.name}` }
}

function mealView(state, meal) {
  const hall = state.halls.find(h => h.id === meal.hallId)
  const current = store.member(meal, state.profile)
  const hosting = Boolean(state.profile && meal.hostId === state.profile.id)
  const left = Boolean(state.profile && !current && meal.exits.some(x => x.userId === state.profile.id))
  const status = store.status(meal)
  const windows = meal.windowIds.map(id => state.windows.find(w => w.id === id)).filter(Boolean).map(w => ({
    ...windowView(state, w), picked: Boolean(current && current.windowId === w.id), count: meal.members.filter(m => m.windowId === w.id).length
  }))
  return {
    ...meal, sign: current && !['ended','cancelled'].includes(status) ? meal.sign : null, hallName: hall.name, campus: hall.campus, fullTime: time.slotTime(meal.startsAt, true), when: time.slotTime(meal.startsAt),
    status, statusText: left && status !== 'cancelled' ? '已退出' : statusText[status], chatClosed: store.chatClosed(meal),
    full: status === 'full', closeInfo: status !== 'open' && !current, joined: Boolean(current), hosting, left, windows,
    floor: windows.length ? windows[0].floor : '', floorLabel: windows.length ? { 一楼: '1F', 二楼: '2F', 三楼: '3F', 四楼: '4F' }[windows[0].floor] || windows[0].floor : '',
    memberCount: meal.members.length, place: hall.name + (windows.length && windows[0].hallId === hall.id ? windows[0].floor : ''),
    late: meal.startsAt - Date.now() < 60 * 60000,
    canManage: Boolean(current) && (status === 'open' || status === 'full'),
    members: meal.members.map((m, i) => ({ ...m, initial: m.name[0], tone: i % 4 }))
  }
}

function dishView(state, dish) {
  const w = windowView(state, state.windows.find(item => item.id === dish.windowId))
  const entries = state.reviews.filter(r => r.dishId === dish.id && !r.featured)
  const count = dish.baseCount + entries.length
  const total = dish.baseStars + entries.reduce((sum, r) => sum + r.stars, 0)
  return { ...dish, place: `${w.hallName} · ${w.floor}${w.name.replace(/窗口$/, '')}`, window: w.label,
    hallId: w.hallId, count, rating: count ? (total / count).toFixed(1) : '', ratingText: count ? `★ ${ (total / count).toFixed(1) }　${count} 条评价` : '暂无评分' }
}

function reviewView(review) {
  return { ...review, when: time.slotTime(review.createdAt), initial: review.author[0], starsText: '★'.repeat(review.stars) + '☆'.repeat(5 - review.stars) }
}

function unread(state) {
  if (!state.profile) return 0
  return state.notifications.filter(n => n.ownerId === state.profile.id && !n.read).length + state.meals.reduce((total,m)=>total+store.unread(state,m),0)
}

function flow(screen, options = {}, replace = false) {
  const query = Object.keys(options).filter(k => options[k] !== '' && options[k] !== undefined)
    .map(k => `${encodeURIComponent(k)}=${encodeURIComponent(options[k])}`).join('&')
  const url = `/pages/flow/index?screen=${encodeURIComponent(screen)}${query ? '&' + query : ''}`
  if (replace || getCurrentPages().length >= 9) wx.redirectTo({ url })
  else wx.navigateTo({ url })
}

function tab(name) {
  wx.reLaunch({ url: `/pages/${name}/index` })
}

function toast(title) {
  wx.showToast({ title, icon: 'none' })
}

function error(error, onReturn) {
  if (error.code === 'login' || error.code === 'campus') {
    const screen = error.code === 'login' ? 'login' : 'verification'
    flow(screen, onReturn ? { next: onReturn.screen, id: onReturn.id } : {})
  } else toast(error.message || '暂时无法完成，请稍后再试')
}

function choosePhotos(count) {
  return new Promise((resolve, reject) => {
    const done = () => resolve([])
    const fail = failure => {
      if (String(failure.errMsg).includes('cancel')) done()
      else reject(new Error('无法读取照片，请重试'))
    }
    if (wx.chooseMedia) {
      wx.chooseMedia({ count, mediaType: ['image'], sourceType: ['album', 'camera'],
        success: r => resolve(r.tempFiles.map(f => f.tempFilePath)), fail })
    } else {
      wx.chooseImage({ count, sourceType: ['album', 'camera'], success: r => resolve(r.tempFilePaths), fail })
    }
  })
}

module.exports = { mealView, dishView, windowView, reviewView, unread, flow, tab, toast, error, choosePhotos, levels }
