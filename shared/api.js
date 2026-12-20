// 前后端字段映射与数据同步（把后端饭局同步进本地 store，本地老数据继续保留）
const config = require('../config.js')
const store = require('./store')

// 保持暖食版已有链接可用，新增地点、菜品直接使用数据库编号。
const halls = {101:'lishan',102:'xinyuan'}
const stalls = {201:'crispy',202:'glaze',203:'homefood',204:'tomato-window'}
function local(map,id) { return map[id] || String(id) }
function backend(map,id) { return Object.keys(map).find(k=>map[k]===id) || (/^[1-9]\d*$/.test(id) ? String(id) : null) }

function syncCatalog(done) {
  wx.request({
    url: config.baseUrl + '/api/food/menu',
    header: { Authorization:'Bearer '+config.testToken },
    success: async res => {
      const menu = res.data && res.data.data
      if (!menu || !menu.windows) return done(false)
      const place = r => ({id:String(r.id), hallId:canteenLocalId(r.canteen_id), name:r.name, floor:r.floor_label})
      const catalog = {
        windows: menu.windows.map(r=>({...place(r),id:stallLocalId(r.id)})),
        facilities: menu.facilities.map(place),
        halls: await Promise.all(menu.halls.map(async r=>({id:canteenLocalId(r.id),name:r.name,campus:r.location,
          cover:r.cover ? await downloadFoodImage(r.cover) : ''}))),
        dishes: await Promise.all(menu.dishes.map(async r=>({id:local(BACKEND_TO_DISH,r.id),name:r.name,
          windowId:stallLocalId(r.stall_id), rating:r.rating, count:Number(r.review_count),
          photo:r.photo ? await downloadFoodImage(r.photo) : ''})))
      }
      store.replaceCatalog(catalog)
      done(true)
    },
    fail:()=>done(false)
  })
}

const DIRECTION = { '左侧': 'LEFT', '正前方': 'FRONT', '右侧': 'RIGHT', '对面': 'OPPOSITE' }
const DISTANCE = { '旁边': 'NEAR', '5 米': 'M5', '10 米': 'M10', '15 米': 'M15', '20 米': 'M20', '不确定': 'UNKNOWN' }
const TAGS = { '靠窗': 'WINDOW', '靠墙': 'WALL', '靠过道': 'AISLE', '长桌': 'LONG_TABLE', '四人桌': 'FOUR_TABLE', '六人桌': 'SIX_TABLE' }
const STATUS_MAP = { RECRUITING: 'open', FULL: 'full', ONGOING: 'running', FINISHED: 'ended', CANCELED: 'cancelled', CANCELLED: 'cancelled' }

function statusFromBackend(s) { return STATUS_MAP[String(s || '').toUpperCase()] || 'open' }
function stallIdOfWindow(windowId) { return backend(stalls,windowId) }

// ===== 后端位置/消息 -> 本地结构 =====
const REV_DIRECTION = { LEFT: '左侧', FRONT: '正前方', RIGHT: '右侧', OPPOSITE: '对面' }
const REV_DISTANCE = { NEAR: '旁边', M5: '5 米', M10: '10 米', M15: '15 米', M20: '20 米', UNKNOWN: '不确定' }
const REV_TAGS = { WINDOW: '靠窗', WALL: '靠墙', AISLE: '靠过道', LONG_TABLE: '长桌', FOUR_TABLE: '四人桌', SIX_TABLE: '六人桌' }

function pointViewToLocal(pv, hallId) {
  if (!pv) return null
  return {
    hallId: hallId || 'lishan',
    floor: pv.floorLabel || '',
    kind: pv.anchorKind === 'FACILITY' ? '公共设施' : '餐饮窗口',
    anchorId: pv.anchorKind === 'STALL' ? stallLocalId(pv.anchorId) : String(pv.anchorId),
    anchorName: pv.anchorName || '',
    direction: REV_DIRECTION[pv.directionCode] || '',
    distance: REV_DISTANCE[pv.distanceCode] || '',
    tags: (pv.tags || []).map(t => REV_TAGS[t]).filter(Boolean),
    label: pv.label || '',
    detail: pv.detail || ''
  }
}

function messageViewToLocal(m, remoteUid, profileId, hallId) {
  const own = remoteUid ? String(m.senderId) === remoteUid : Boolean(m.isOwn)
  return {
    id: 'remote-msg-' + m.seq,
    seq: Number(m.seq),
    userId: own ? profileId : String(m.senderId),
    name: m.senderNickname || '同学',
    text: m.content || '',
    kind: m.messageKind || 'QUICK',
    phraseCode: m.phraseCode || undefined,
    phraseVersion: m.phraseVersion || 1,
    lateMinutes: m.lateMinutes,
    time: new Date(m.sentAt).getTime() || Date.now(),
    point: m.location ? pointViewToLocal(m.location, hallId) : undefined,
    local: true
  }
}

// 把后端消息列表写进本地 store
function importMessages(detailOrPartyId, list) {
  const state = store.read()
  const remoteUid = String(state.remoteUserId || '')
  const profileId = (state.profile && state.profile.id) || 'demo'
  const partyId = typeof detailOrPartyId === 'string' ? detailOrPartyId : detailOrPartyId.partyId
  const meal = state.meals.find(m => m.id === partyId)
  const hallId = (meal && meal.hallId) || (typeof detailOrPartyId === 'object' ? canteenLocalId(detailOrPartyId.canteenId) : 'lishan')
  const mapped = (list || []).map(m => messageViewToLocal(m, remoteUid, profileId, hallId))
  if (mapped.length) store.importMessages(partyId, mapped)
}

// 快捷短句 / 迟到 / 位置 -> 后端 SendMessageRequest
function buildSendPayload(kind, value, hallId, windowId) {
  const clientMsgId = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
  if (kind === 'LOCATION') {
    const point = buildPoint({ hallId, windowId, point: value })
    return { clientMsgId, messageKind: 'LOCATION', location: point }
  }
  if (kind === 'G1_5') return { clientMsgId, messageKind: 'LATE', lateMinutes: Number(value) }
  if (kind === 'G0_0') return { clientMsgId, messageKind: 'DEPART' }
  if (kind === 'G0_1') return { clientMsgId, messageKind: 'ARRIVE' }
  return { clientMsgId, messageKind: 'QUICK', phraseCode: kind, phraseVersion: 1 }
}

function canteenBackendId(id) { return backend(halls,id) }
function canteenLocalId(id) { return local(halls,id) }
function stallLocalId(id) { return local(stalls,id) }

function mapCodes(p) {
  return {
    directionCode: DIRECTION[p.direction] || null,
    distanceCode: DISTANCE[p.distance] || null,
    tags: (p.tags || []).map(t => TAGS[t]).filter(Boolean)
  }
}

// 把本地表单里的集合点转成后端 PointRequest 格式
function buildPoint(form) {
  const p = form.point || {}
  const state = store.read()
  const facility = p.kind === '公共设施'
  const choices = facility ? state.facilities : state.windows
  const anchor = (choices || []).find(x=>x.hallId===form.hallId && x.floor===p.floor && x.id===p.anchorId)
  if (!anchor) throw Error('请重新选择有效的集合点')
  return {floorLabel:anchor.floor, anchorKind:facility?'FACILITY':'STALL',
    anchorId:facility?anchor.id:stallIdOfWindow(anchor.id), ...mapCodes(p)}
}

// 组装 POST /api/parties 的请求体
function buildCreatePayload(form) {
  const canteenId = canteenBackendId(form.hallId)
  if (!store.read().windows.some(w=>w.hallId===form.hallId && w.id===form.windowId)) throw Error('请重新选择有效的窗口')
  return {
    title: form.name,
    mealTime: form.date + 'T' + form.time + ':00+08:00',
    canteenId: canteenId,
    stallId: stallIdOfWindow(form.windowId),
    capacity: Number(form.capacity),
    remark: form.notes || '',
    signFoodCode: canteenId === '102' ? 'rice' : 'leg',
    point: buildPoint(form)
  }
}

// ========== 当前后端身份同步 ==========
// 调 /api/me/profile 确认当前 token 对应的账号，切换账号时自动清掉上一个账号的后端饭局缓存
function syncIdentity(done) {
  const token = config.testToken
  const finish = me => {
    if (token !== config.testToken) return
    if (me) store.syncRemoteUser(me.userId, me.nickname, me)
    else store.syncRemoteUser('', '', {verifyStatus:'UNVERIFIED'})
    if (done) done()
  }
  wx.request({
    url: config.baseUrl + '/api/me/profile',
    header: { Authorization:'Bearer '+token },
    success: res => finish(res.statusCode===200 && res.data && res.data.code==='OK' && res.data.data),
    fail: () => finish(null)
  })
}

// 拉取后端站内通知并合并进本地（返回原始列表，方便页面找待弹窗提醒）
function syncNotifications(done) {
  const owner = store.read().remoteUserId
  wx.request({
    url: config.baseUrl + '/api/me/notifications',
    method: 'GET',
    header: { 'Authorization': 'Bearer ' + config.testToken },
    data: { page: 1, pageSize: 30 },
    success: res => {
      if (res.statusCode === 200 && res.data && res.data.code === 'OK') {
        const state = store.read()
        if (owner !== state.remoteUserId) return done && done([])
        const profileId = (state.profile && state.profile.id) || 'demo'
        const list = (res.data.data || {}).list || res.data.data || []
        const mapped = list.map(n => ({
          id: String(n.notificationId),
          ownerId: profileId,
          kind: n.type === 'MEAL_REMINDER' ? 'reminder' : (n.type === 'CERT_RESULT' ? 'cert' : 'info'),
          type: n.type,
          title: n.title || '通知',
          body: n.body || '',
          mealId: n.partyId ? String(n.partyId) : '',
          time: n.createdAt ? new Date(n.createdAt).getTime() : Date.now(),
          read: Boolean(n.readAt),
          popupHandled: Boolean(n.popupHandledAt),
          remote: true
        }))
        if (mapped.length) store.importNotifications(mapped)
        if (done) done(mapped)
        return
      }
      if (done) done([])
    },
    fail: () => { if (done) done([]) }
  })
}

function markPopupHandled(notificationId) {
  wx.request({ url: config.baseUrl + '/api/me/notifications/' + notificationId + '/popup-handled', method: 'PUT', header: { 'Authorization': 'Bearer ' + config.testToken } })
}
function markNotificationRead(notificationId) {
  wx.request({ url: config.baseUrl + '/api/me/notifications/' + notificationId + '/read', method: 'PUT', header: { 'Authorization': 'Bearer ' + config.testToken } })
}

// ===== 菜品/评价：本地 seed 菜品 id -> 后端菜品 id =====
const BACKEND_TO_DISH = { '401': 'chicken', '402': 'wings', '403': 'tomato' }
function dishBackendId(localId) { return backend(BACKEND_TO_DISH,localId) }

function parseTime(v) {
  if (!v) return Date.now()
  const t = new Date(String(v).replace(' ', 'T')).getTime()
  return isNaN(t) ? Date.now() : t
}

// 上传评价/证件图片，返回 objectKey
function uploadFoodImage(purpose, filePath) {
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      url: config.baseUrl + '/api/food/images?purpose=' + purpose,
      filePath,
      name: 'file',
      header: { 'Authorization': 'Bearer ' + config.testToken },
      success: up => {
        let p = {}
        try { p = JSON.parse(up.data || '{}') } catch (e) {}
        if (up.statusCode === 200 && p.code === 'OK' && p.data && p.data.objectKey) resolve(p.data.objectKey)
        else reject(new Error((p && p.message) || '图片上传失败'))
      },
      fail: () => reject(new Error('图片上传失败'))
    })
  })
}

// 后端评价图片需要带 token 下载成临时文件才能在小程序展示
function downloadFoodImage(key) {
  return new Promise(resolve => {
    wx.downloadFile({
      url: config.baseUrl + '/api/food/images/' + encodeURIComponent(key),
      header: { 'Authorization': 'Bearer ' + config.testToken },
      success: r => resolve(r.statusCode === 200 ? r.tempFilePath : ''),
      fail: () => resolve('')
    })
  })
}

function mapBackendReview(r, opts) {
  const localDishId = (opts && opts.dishId) || local(BACKEND_TO_DISH,r.dish_id)
  return {
    id: 'bk-' + String(r.id),
    remote: true,
    mine: Boolean(opts && opts.mine),
    userId: opts && opts.mine ? 'remote-me' : 'remote-' + String(r.id),
    author: r.nickname || '同学',
    dishId: localDishId,
    reason: opts && opts.mine && r.state==='rejected' ? r.reason || '' : '',
    partyId:r.party_id || '',
    dishName: r.name || '',
    stars: Number(r.stars) || 0,
    text: r.content || '',
    state: String(r.state || 'pending').toLowerCase(),
    photos: [],
    photoKeys: Array.isArray(r.photos) ? r.photos : [],
    createdAt: parseTime(r.created_at)
  }
}

function finishReviewPhotos(list, done) {
  Promise.all(list.map(r => Promise.all((r.photoKeys || []).map(downloadFoodImage)).then(paths => {
    r.photos = paths.filter(Boolean)
  }))).then(() => { if (done) done(list) })
}

// 拉某道菜「已审核通过」的评价；传 sort=newest|rating
function syncDishReviews(localDishId, sort, done) {
  const backendId = dishBackendId(localDishId)
  if (!backendId) { if (done) done([]); return }
  wx.request({
    url: config.baseUrl + '/api/food/dishes/' + backendId,
    method: 'GET',
    header: { 'Authorization': 'Bearer ' + config.testToken },
    data: { sort: sort === 'rating' ? 'rating' : 'newest' },
    success: res => {
      if (res.statusCode === 200 && res.data && res.data.code === 'OK' && res.data.data) {
        const list = (res.data.data.reviews || []).map(r => mapBackendReview(r, { dishId: localDishId, mine: false }))
        finishReviewPhotos(list, () => {
          store.mergeReviews(localDishId,list)
          if (done) done(list)
        })
        return
      }
      if (done) done([])
    },
    fail: () => { if (done) done([]) }
  })
}

// 拉「我的评价」（包含待审核/已通过/已驳回/已隐藏）
function syncMyReviews(done) {
  const owner = store.read().remoteUserId
  wx.request({
    url: config.baseUrl + '/api/food/reviews/mine',
    method: 'GET',
    header: { 'Authorization': 'Bearer ' + config.testToken },
    success: res => {
      if (res.statusCode === 200 && res.data && res.data.code === 'OK') {
        const list = (res.data.data || []).map(r => mapBackendReview(r, { mine: true }))
        finishReviewPhotos(list, () => {
          store.saveMine(owner,list)
          if (done) done(list)
        })
        return
      }
      if (done) done([])
    },
    fail: () => { if (done) done([]) }
  })
}

// 把后端饭局列表项转成一条本地 meal 记录（这样详情页/我的饭局/广场都能复用原来本地渲染）
function overviewToMeal(item, opts) {
  const state = store.read()
  const profile = state.profile || { id: 'demo', name: '小林' }
  const isHost = Boolean(opts && opts.tab === 'hosting')
  const isMember = isHost || Boolean(opts && opts.tab === 'joined')
  const hallId = canteenLocalId(item.canteenId)
  const windowId = (state.windows.find(w=>w.hallId===hallId)||{}).id
  const status = STATUS_MAP[String(item.status || '').toUpperCase()] || 'open'
  const me = { userId: profile.id, name: profile.name, windowId, joinedAt: Date.now() }
  return {
    hallName:item.canteenName,
    id: item.partyId,
    name: item.title || '饭局',
    startsAt: new Date(item.mealTime).getTime() || Date.now(),
    hallId,
    windowIds: [windowId],
    spot: item.locationLabel || '',
    notes: item.remark || '',
    capacity: item.capacity || 4,
    hostId: isHost ? profile.id : ((item.owner && item.owner.userId) || 'backend-host'),
    hostName: (item.owner && item.owner.nickname) || '发起人',
    createdAt: Date.now(),
    // 只有「我的饭局」接口返回的饭局才确定当前用户是成员；广场列表只展示，不算加入
    members: isMember ? [me] : [],
    exits: [],
    remoteStatus: status,
    cancelled: status === 'cancelled',
    chatLastSeq: 0,
    remoteMemberCount: item.memberCount || 0,
    remoteUserId: state.remoteUserId || ''
  }
}

// 把后端列表批量同步进本地 store（已存在的只更新状态，不会重复添加）
function importOverview(list, opts) {
  const meals = (list || []).filter(x => x && x.partyId).map(x => overviewToMeal(x, opts))
  if (meals.length) store.importMeals(meals)
}

// 发起饭局成功 / 重新拉详情后，把后端详情转成本地 meal 写入 store（成员、发起人全部以后端为准）
function importDetail(detail) {
  if (!detail || !detail.partyId) return null
  const state = store.read()
  const profile = state.profile || { id: 'demo', name: '小林' }
  const remoteUid = String(state.remoteUserId || '')
  const hallId = canteenLocalId(detail.canteenId)
  const backendMembers = Array.isArray(detail.members) ? detail.members : []
  const backendWindows = Array.isArray(detail.windows) ? detail.windows : []
  const windowIds = []
  const localMembers = []
  backendMembers.forEach(bm => {
    const stallId = bm.selectedStallId || (backendWindows.find(w => String(w.userId) === String(bm.userId)) || {}).stallId
    const windowId = stallId ? stallLocalId(stallId) : ((state.windows.find(w=>w.hallId===hallId)||{}).id)
    if (windowIds.indexOf(windowId) < 0) windowIds.push(windowId)
    const isMe = remoteUid && String(bm.userId) === remoteUid
    const viewer = detail.viewer || {}
    localMembers.push({
      userId: isMe ? profile.id : String(bm.userId),
      name: bm.nickname || '同学',
      windowId,
      joinedAt: bm.joinedAt ? new Date(bm.joinedAt).getTime() : Date.now(),
      departedAt: bm.departedAt ? new Date(bm.departedAt).getTime() : null,
      arrivedAt: bm.arrivedAt ? new Date(bm.arrivedAt).getTime() : null,
      membershipVersion: isMe && viewer.membershipVersion ? viewer.membershipVersion : (bm.membershipVersion || 1),
      chatJoinSeq: isMe && viewer.chatJoinSeq !== undefined && viewer.chatJoinSeq !== null ? Number(viewer.chatJoinSeq) : (bm.chatJoinSeq || 0),
      lastReadSeq: isMe && viewer.lastReadSeq !== undefined && viewer.lastReadSeq !== null ? Number(viewer.lastReadSeq) : (bm.lastReadSeq || 0)
    })
  })
  backendWindows.forEach(w => {
    const windowId = w.stallId ? stallLocalId(w.stallId) : null
    if (windowId && windowIds.indexOf(windowId) < 0) windowIds.push(windowId)
  })
  if (!windowIds.length) windowIds.push((state.windows.find(w=>w.hallId===hallId)||{}).id)
  const ownerId = detail.owner && detail.owner.userId ? String(detail.owner.userId) : ''
  const status = STATUS_MAP[String(detail.status || '').toUpperCase()] || 'open'
  const sign = detail.sign ? {
    no: detail.sign.no,
    name: detail.sign.foodCode === 'rice' ? '米饭小队' : '鸡腿小队',
    art: detail.sign.foodCode === 'rice' ? 'rice' : 'leg',
    active: detail.sign.active !== false
  } : null
  const pin = detail.pin && detail.pin.messageSeq ? {
    messageId: 'remote-msg-' + detail.pin.messageSeq,
    pinnedBy: detail.pin.pinnedBy ? String(detail.pin.pinnedBy) : '',
    pinnedAt: detail.pin.pinnedAt ? new Date(detail.pin.pinnedAt).getTime() : Date.now()
  } : null
  const meal = {
    hallName:detail.canteenName,
    id: detail.partyId,
    name: detail.title || '饭局',
    startsAt: new Date(detail.mealTime).getTime() || Date.now(),
    hallId,
    windowIds,
    spot: (detail.point && detail.point.label) || '',
    point: pointViewToLocal(detail.point, hallId),
    notes: detail.remark || '',
    capacity: detail.capacity || 4,
    // 当前 token 是发起人才把 hostId 设为本地当前用户，否则保留后端发起人 id（不会等于本地 profile.id）
    hostId: remoteUid && ownerId === remoteUid ? profile.id : (ownerId || 'backend-host'),
    hostName: (detail.owner && detail.owner.nickname) || '发起人',
    createdAt: Date.now(),
    members: localMembers,
    exits: [],
    remoteStatus: status,
    cancelled: status === 'cancelled',
    chatLastSeq: detail.chatLastSeq ? Number(detail.chatLastSeq) : 0,
    remoteMemberCount: detail.memberCount || localMembers.length,
    remoteUserId: remoteUid,
    pin,
    sign
  }
  store.importMeals([meal])
  return meal
}

module.exports = {
  syncCatalog, buildCreatePayload, buildPoint, buildSendPayload, importOverview, importDetail, importMessages, syncIdentity,
  syncNotifications, markPopupHandled, markNotificationRead,
  dishBackendId, uploadFoodImage, syncDishReviews, syncMyReviews,
  statusFromBackend, stallIdOfWindow, pointViewToLocal,
  canteenBackendId, canteenLocalId, stallLocalId
}