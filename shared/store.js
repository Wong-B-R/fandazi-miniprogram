const { initial, person } = require('./seed')

const meeting = require('./meeting')
const KEY = 'fandazi-warm-v1'
const MINUTE = 60000
const MEAL_DURATION = 75 * MINUTE
const HOUR = 60 * MINUTE
const clean = value => String(value || '').trim()
let sequence = 0
let otp = null

function id(prefix) {
  sequence += 1
  return `${prefix}-${Date.now().toString(36)}-${sequence.toString(36)}`
}

function fail(message, code = 'bad-input') {
  const error = new Error(message)
  error.code = code
  throw error
}

function read() {
  const saved = wx.getStorageSync(KEY)
  const state = saved || JSON.parse(JSON.stringify(initial()))
  if (!state.reviewDetailsReady) {
    const demos = initial().reviews
    state.reviews.push(...demos.filter(r => !state.reviews.some(old => old.id === r.id)))
    state.reviewDetailsReady = true
    wx.setStorageSync(KEY, state)
  }
  if (!state.meetingVersion) {
    for (const w of initial().windows) {
      if (!state.windows.some(x => x.id === w.id)) state.windows.push(w)
    }
    for (const meal of state.meals) {
      if (!meal.cancelled && status(meal)!=='ended') meal.sign = meeting.allocate(state,meal)
      const entries = state.chat[meal.id] || []
      entries.forEach((msg,i)=>{ msg.seq=i+1 })
      meal.chatLastSeq = entries.length
      for (const m of meal.members) Object.assign(m,{membershipVersion:1,chatJoinSeq:0,lastReadSeq:0})
    }
    state.meetingVersion = 1
    wx.setStorageSync(KEY, state)
  }
  return state
}

function write(change) {
  const state = read()
  const result = change(state)
  wx.setStorageSync(KEY, state)
  return result
}

function status(meal, now = Date.now()) {
  if (meal.cancelled || meal.remoteStatus === 'cancelled') return 'cancelled'
  if (meal.remoteStatus === 'ended') return 'ended'
  if (now >= meal.startsAt + MEAL_DURATION) return 'ended'
  if (meal.remoteStatus === 'running' || now >= meal.startsAt) return 'running'
  const count = Math.max(meal.members.length, meal.remoteMemberCount || 0)
  if (meal.remoteStatus === 'full' || count >= meal.capacity) return 'full'
  return 'open'
}

// 切换测试账号时：清掉其他账号（含旧版本没打 remoteUserId 标记）同步进来的后端饭局，本地演示数据保留；并同步当前昵称
function syncRemoteUser(userId, nickname, me) {
  const uid = String(userId)
  write(state => {
    // remoteStatus 有值 = 后端同步进来的饭局；只保留属于当前 uid 的
    state.meals = state.meals.filter(m => m.remoteStatus === undefined || String(m.remoteUserId || '') === uid)
    if (state.remoteUserId !== uid) {
      state.myReviews = []
      state.notifications = []
    }
    state.remoteUserId = uid
    if (state.profile) state.profile = {...state.profile}
    if (state.profile && nickname) state.profile.name = nickname
    if (state.profile && me) {
      const vs = String(me.verifyStatus || 'UNVERIFIED').toUpperCase()
      const v = me.verification || {}
      const docType = v.documentType
      const kind = docType === 'CAMPUS_CARD' ? '校园卡' : (docType === 'STUDENT_ID' ? '学生证' : ((state.profile.campus || {}).kind || ''))
      state.profile.campus = {
        state: vs === 'APPROVED' ? 'approved' : vs === 'PENDING' ? 'pending' : vs === 'REJECTED' ? 'rejected' : 'unverified',
        reason: vs==='REJECTED' ? v.reason || '' : '',
        school: v.schoolName || '深圳大学',
        kind,
        requestId: v.requestId || '',
        status: v.status || ''
      }

    }
  })
}

// 把后端站内通知合并进本地通知列表（按 id 去重，后端字段为准）
function importNotifications(list) {
  const items = (list || []).filter(Boolean)
  write(state => {
    for (const n of items) {
      const old = state.notifications.find(x => x.id === n.id)
      if (old) Object.assign(old, n)
      else state.notifications.unshift(n)
    }
  })
}

// 把后端拉回来的饭局合并进本地 store（已存在则更新状态/人数，不重复添加）
function importMeals(list) {
  const items = (list || []).filter(Boolean)
  if (!items.length) return
  write(state => {
    for (const meal of items) {
      const old = state.meals.find(m => m.id === meal.id)
      if (!old) {
        state.meals.unshift(meal)
      } else {
        if (meal.hallName) old.hallName = meal.hallName
        old.name = meal.name
        old.startsAt = meal.startsAt
        old.capacity = meal.capacity
        old.remoteStatus = meal.remoteStatus
        old.cancelled = meal.cancelled
        old.remoteMemberCount = meal.remoteMemberCount
        if (meal.spot) old.spot = meal.spot
        if (meal.sign) old.sign = meal.sign
        if (meal.point) old.point = meal.point
        if (meal.remoteStatus !== undefined && meal.pin !== undefined) old.pin = meal.pin || null
        if (meal.chatLastSeq !== undefined) old.chatLastSeq = meal.chatLastSeq
        const me = state.profile && state.profile.id
        if (meal.remoteStatus !== undefined) {
          // 后端饭局：成员/发起人以后端这次返回的为准
          old.remoteUserId = meal.remoteUserId
          if (meal.hostId !== undefined) old.hostId = meal.hostId
          const incoming = Array.isArray(meal.members) ? meal.members : []
          const merged = (old.members || []).filter(x => x.userId !== me)
          incoming.forEach(x => {
            if (x.userId === me) return
            const idx = merged.findIndex(o => o.userId === x.userId)
            if (idx >= 0) merged[idx] = x
            else merged.push(x)
          })
          const mine = incoming.find(x => x.userId === me)
          old.members = mine ? [mine, ...merged] : merged
          if (Array.isArray(meal.members)) {
            // 加入后首次导入时，把已选窗口补进可选窗口
            meal.members.forEach(m => { if (m.windowId && (old.windowIds || []).indexOf(m.windowId) < 0) old.windowIds.push(m.windowId) })
          }
        } else if (me && meal.hostId === me) {
          // 本地演示饭局：保持旧逻辑
          old.hostId = me
        }
      }
    }
  })
}

function gate(profile, needsCampus = true) {
  if (!profile) fail('请先用手机号登录', 'login')
  if (needsCampus && profile.campus.state !== 'approved') fail('请先完成校园认证', 'campus')
  return profile
}

function findMeal(state, mealId) {
  const meal = state.meals.find(item => item.id === mealId)
  if (!meal) fail('这个饭局不存在或已移除', 'not-found')
  return meal
}

function member(meal, profile) {
  return profile && meal.members.find(user => user.userId === profile.id)
}

function requireMember(state, meal) {
  if (!member(meal, state.profile)) fail('加入饭局后可以使用此功能', 'membership')
  return state.profile
}

function sendCode(phone) {
  if (!/^1\d{10}$/.test(phone)) fail('请输入有效的 11 位手机号')
  const now = Date.now()
  if (otp && otp.phone === phone && now < otp.resendAt) fail('请稍后再获取验证码')
  otp = { phone, expiresAt: now + 5 * MINUTE, resendAt: now + MINUTE }
  return { expiresAt: otp.expiresAt, resendAt: otp.resendAt }
}

function userKey(phone) {
  let key = 2166136261
  for (const digit of phone) key = Math.imul(key ^ digit.charCodeAt(0), 16777619)
  return 'local-' + (key >>> 0).toString(36)
}

function login(phone, code) {
  if (!/^1\d{10}$/.test(phone) || !/^\d{6}$/.test(code)) fail('请输入手机号和 6 位验证码')
  if (!otp || otp.phone !== phone || Date.now() >= otp.expiresAt) fail('验证码已过期，请重新获取', 'expired')
  if (code !== '123456') fail('验证码不正确', 'invalid-code')
  const key = userKey(phone)
  const profile = write(state => {
    const next = state.accounts[key] || {
      id: key, name: '新饭搭子', phone: `${phone.slice(0, 3)} **** ${phone.slice(-4)}`, credit: 100,
      campus: { state: 'unverified', school: '深圳大学', kind: '' }
    }
    state.accounts[key] = next
    state.profile = next
    return next
  })
  otp = null
  return profile
}

function signOut() {
  write(state => {
    state.profile = null
    state.remoteUserId = ''
    state.myReviews = []
    state.notifications = []
  })
  otp = null
}

function certify(kind) {
  return write(state => {
    const profile = gate(state.profile, false)
    if (profile.campus.state === 'pending') fail('你已经提交过校园认证')
    if (!['学生证', '校园卡'].includes(kind)) fail('请选择证件类型')
    profile.campus = { school: '深圳大学', kind, state: 'pending', submittedAt: Date.now() }
    state.accounts[profile.id] = profile
    state.profile = profile
  })
}

// 两场饭局首尾相接时不冲突。
function scheduleConflict(state, startsAt) {
  const user = state.profile
  if (!user || !Number.isFinite(startsAt)) return null
  return state.meals.find(m => !m.cancelled &&
    (m.hostId === user.id || member(m, user)) &&
    Math.abs(m.startsAt - startsAt) < MEAL_DURATION) || null
}

function requireFreeTime(state, startsAt) {
  if (scheduleConflict(state, startsAt)) fail('这个时间已有饭局，请至少间隔 75 分钟', 'time-conflict')
}

function createMeal(values) {
  return write(state => {
    const user = gate(state.profile)
    const name = clean(values.name), notes = clean(values.notes)
    if (!values.point || values.point.hallId!==values.hallId) fail('请选择集合点')
    const point = meeting.picker(state,values.hallId,values.point).point
    const spot = [point.label,point.detail].filter(Boolean).join(' · ')
    const capacity = Number(values.capacity)
    const foodWindow = state.windows.find(item => item.id === values.windowId && item.hallId === values.hallId)
    if (!name || name.length > 24) fail('请填写 24 字以内的饭局名称')

    if (!Number.isFinite(values.startsAt) || values.startsAt <= Date.now()) fail('请选择未来的集合时间')
    requireFreeTime(state, values.startsAt)
    if (!foodWindow) fail('请选择用餐食堂和窗口')
    if (!Number.isInteger(capacity) || capacity < 2 || capacity > 6) fail('人数上限应为 2 到 6 人')
    if (notes.length > 255) fail('备注最多 255 字')
    const meal = {
      id: id('meal'), name, startsAt: values.startsAt, hallId: values.hallId, windowIds: [foodWindow.id], spot,
      notes, capacity, hostId: user.id, hostName: user.name, createdAt: Date.now(), members: [person(user, foodWindow.id)], exits: []
    }
    meal.point = point
    meal.sign = meeting.allocate(state,meal)
    meal.chatLastSeq = 0
    Object.assign(meal.members[0],{membershipVersion:1,chatJoinSeq:0,lastReadSeq:0})
    state.meals.unshift(meal)
    return meal
  })
}

function join(mealId, windowId) {
  return write(state => {
    const user = gate(state.profile)
    const meal = findMeal(state, mealId)
    if (member(meal, user)) return false
    if (status(meal) === 'full') fail('报名人数已满', 'full')
    if (status(meal) !== 'open') fail('这场饭局已停止报名', 'closed')
    if (!meal.windowIds.includes(windowId)) fail('请先选择计划去的窗口')
    requireFreeTime(state, meal.startsAt)
    const exit = meal.exits.find(e=>e.userId===user.id)
    const cursor = meal.chatLastSeq || 0
    meal.members.push({...person(user,windowId),membershipVersion:1+(exit && exit.version || 0),chatJoinSeq:cursor,lastReadSeq:cursor})
    notify(state,meal.hostId,'detail',user.name+'加入了饭局',meal.name,meal.id)
    notify(state, user.id, 'join', '你已经加入饭局', meal.name, meal.id)
    return true
  })
}

function attachWindow(mealId, selected, draft) {
  return write(state => {
    gate(state.profile)
    const meal = findMeal(state, mealId)
    const stage = status(meal)
    if (stage !== 'open' && !(stage === 'full' && member(meal, state.profile))) fail('这场饭局已停止调整窗口')
    let item = state.windows.find(w => w.id === selected)
    if (!item && draft) {
      const name = clean(draft.name), floor = clean(draft.floor), hallName = clean(draft.hallName)
      let hall = state.halls.find(h => draft.hallId ? h.id === draft.hallId : h.name === hallName)
      if (!name || !floor || (!hall && !hallName)) fail('请填写食堂、楼层和窗口名称')
      if (!hall) {
        hall = { id: id('hall'), name: hallName, campus: '粤海校区' }
        state.halls.push(hall)
      }
      item = state.windows.find(w => w.hallId === hall.id && w.floor === floor && w.name === name)
      if (!item) {
        item = { id: id('window'), hallId: hall.id, floor, name }
        state.windows.push(item)
      }
    }
    if (!item) fail('请选择一个有效窗口')
    if (!meal.windowIds.includes(item.id)) meal.windowIds.push(item.id)
    return item.id
  })
}

function selectWindow(mealId, windowId) {
  write(state => {
    const meal = findMeal(state, mealId)
    const user = requireMember(state, meal)
    if (!['open', 'full'].includes(status(meal)) || !meal.windowIds.includes(windowId)) fail('当前不能更换窗口')
    member(meal, user).windowId = windowId
  })
}

function leave(mealId) {
  return write(state => {
    const meal = findMeal(state, mealId)
    const user = requireMember(state, meal)
    if (meal.hostId === user.id) fail('发起人可以取消这场饭局')
    if (!['open', 'full'].includes(status(meal))) fail('当前不能退出饭局')
    const late = meal.startsAt - Date.now() < HOUR
    const version = member(meal,user).membershipVersion
    for (const key of ['reminders','checkins']) state[key]=state[key].filter(x=>x.mealId!==mealId || x.userId!==user.id)
    notify(state,meal.hostId,'detail',user.name+'退出了饭局',meal.name,meal.id)
    meal.members = meal.members.filter(m => m.userId !== user.id)
    meal.exits = meal.exits.filter(m => m.userId !== user.id)
    meal.exits.push({ userId: user.id, at: Date.now(), version, late })
    return late
  })
}

function cancel(mealId) {
  write(state => {
    const meal = findMeal(state, mealId)
    const user = requireMember(state, meal)
    if (meal.hostId !== user.id || !['open', 'full'].includes(status(meal))) fail('当前不能取消饭局')
    meal.cancelled = true
    meal.members.filter(m => m.userId !== user.id).forEach(m => {
      notify(state, m.userId, 'cancel', `${meal.name}已取消`, '发起人取消了这场饭局', mealId)
    })
  })
}

function notify(state, userId, kind, title, body, mealId) {
  state.notifications.unshift({ id: id('notice'), ownerId: userId, kind, title, body, mealId, time: Date.now(), read: false })
}

function markRead(noticeId) {
  write(state => {
    if (!state.profile) return
    const notice = state.notifications.find(a => a.id === noticeId && a.ownerId === state.profile.id)
    if (notice) notice.read = true
  })
}

function chatClosed(meal, now = Date.now()) {
  return meal.cancelled || now >= meal.startsAt + MEAL_DURATION + 24 * HOUR
}

function active(state,meal) {
  const user = requireMember(state,meal)
  if (chatClosed(meal) || status(meal)==='ended') fail('本场饭局已关闭互动')
  return user
}

function visible(state,meal) {
  const m = member(meal,state.profile)
  if (!m || chatClosed(meal)) return []
  return (state.chat[meal.id] || []).filter(x=>x.seq>m.chatJoinSeq)
}

function unread(state,meal) {
  const m = member(meal,state.profile)
  return visible(state,meal).filter(x=>x.userId!==m.userId && x.seq>m.lastReadSeq).length
}

function markChatRead(mealId,seq) {
  write(state=>{
    const meal=findMeal(state,mealId), m=member(meal,state.profile)
    if(m && !chatClosed(meal)) m.lastReadSeq=Math.max(m.lastReadSeq,Math.min(seq,meal.chatLastSeq))
  })
}

function appendMessage(state,mealId,user,text,kind,extra={}) {
  const meal=findMeal(state,mealId)
  const entries=state.chat[mealId] || []
  entries.push({id:id('chat'),seq:++meal.chatLastSeq,userId:user.id,name:user.name,
    membershipVersion:member(meal,user).membershipVersion,text,kind,time:Date.now(),...extra})
  state.chat[mealId]=entries
}

function sendMessage(mealId,code,value) {
  if(code==='G0_0'||code==='G0_1') return checkIn(mealId,code==='G0_0'?'going':'arrived')
  write(state=>{
    const meal=findMeal(state,mealId), user=active(state,meal)
    if(code==='LOCATION'){
      if(!value || value.hallId!==meal.hallId) fail('位置不属于本局食堂')
      const point=meeting.picker(state,meal.hallId,value).point
      return appendMessage(state,mealId,user,'分享了位置 · '+point.label,'LOCATION',{point})
    }
    if(code==='G1_5'){
      if(!meeting.minutes.includes(value)) fail('请选择迟到时间')
      return appendMessage(state,mealId,user,'我可能会迟到 '+value+' 分钟','LATE',{lateMinutes:value})
    }
    for(const group of meeting.groups){
      const phrase=group.items.find(v=>v.code===code)
      if(phrase) return appendMessage(state,mealId,user,phrase.text,'QUICK',{phraseCode:code,phraseVersion:1})
    }
    fail('请选择快捷消息')
  })
}

function pinSeat(mealId,messageId) {
  write(state=>{
    const meal=findMeal(state,mealId), user=active(state,meal)
    if(meal.hostId!==user.id) fail('仅发起人可以置顶')
    const msg=visible(state,meal).find(x=>x.id===messageId && x.kind==='LOCATION')
    if(!msg) fail('该位置不可用')
    meal.pin={messageId,pinnedBy:user.id,pinnedAt:Date.now()}
  })
}

function checkIn(mealId, action) {
  write(state => {
    const meal = findMeal(state, mealId), user = requireMember(state, meal)
    if (chatClosed(meal) || status(meal) === 'ended') fail('这场饭局已经结束')
    if (!['going', 'arrived'].includes(action)) fail('状态无效')
    const previous = state.checkins.find(c => c.mealId === meal.id && c.userId === user.id)
    if (previous && (previous.action === 'arrived' || previous.action === action)) return
    member(meal,user)[action==='arrived'?'arrivedAt':'departedAt']=Date.now()
    if (previous) previous.action = action
    else state.checkins.push({ mealId, userId: user.id, action })
    appendMessage(state, mealId, user, action === 'arrived' ? '我到了' : '我出发了', action==='arrived'?'ARRIVE':'DEPART')
  })
}

function setReminder(mealId, minutes) {
  const value = Number(minutes)
  if (![0, 10, 30].includes(value)) fail('请选择提醒时间')
  write(state => {
    const meal = findMeal(state, mealId), user = requireMember(state, meal)
    if (!['full', 'open'].includes(status(meal))) fail('这场饭局已开始或结束')
    const current=member(meal,user)
    const existing = state.reminders.find(r => r.mealId === mealId && r.userId === user.id)
    if (existing && existing.minutes === value) return
    current.reminderConfigVersion=(current.reminderConfigVersion||0)+1
    const config={mealId,userId:user.id,minutes:value,sent:false,
      version:current.membershipVersion,configVersion:current.reminderConfigVersion}
    if(existing) Object.assign(existing,config)
    else state.reminders.push(config)
  })
  deliverReminders()
}

function deliverReminders() {
  const state = read()
  const now = Date.now()
  let changed = false
  for (const r of state.reminders) {
    if (!r.minutes || r.sent) continue
    const meal = state.meals.find(x => x.id === r.mealId)
    if (!meal || meal.cancelled || !meal.members.some(m => m.userId === r.userId) || now >= meal.startsAt || meal.startsAt - now > r.minutes * MINUTE) continue
    const current=meal.members.find(m=>m.userId===r.userId)
    if(r.version && (current.membershipVersion!==r.version || current.reminderConfigVersion!==r.configVersion)) continue
    const remain = Math.max(1, Math.ceil((meal.startsAt - now) / MINUTE))
    notify(state, r.userId, 'reminder', `离开饭还有 ${remain} 分钟`, `${meal.name} · ${meal.spot}集合`, meal.id)
    r.sent = true
    changed = true
  }
  if (changed) wx.setStorageSync(KEY, state)
}

function addReview(data) {
  return write(state => {
    const user = gate(state.profile)
    const dish = state.dishes.find(item => item.id === data.dishId)
    const text = clean(data.text), stars = Number(data.stars)
    if (!dish || !Number.isInteger(stars) || stars < 1 || stars > 5) fail('请先为菜品打星')
    if (!text) fail('请填写评价内容')
    if (text.length > 200) fail('评价最多 200 字')
    if (data.mealId) {
      const meal = findMeal(state, data.mealId)
      if (status(meal) !== 'ended' || !member(meal, user)) fail('饭局结束后，参加过的成员可以评价')
    }
    const info = { userId: user.id, author: user.name, dishId: dish.id, mealId: data.mealId || '', stars, text, photos: (data.photos || []).slice(0, 3), createdAt: Date.now() }
    state.reviews.unshift({ id: id('review'), ...info })
    return dish.id
  })
}

// 把后端群聊消息合并进本地缓存（按 seq / id 去重）
function importMessages(mealId, list) {
  write(state => {
    const meal = findMeal(state, mealId)
    const entries = (list || []).slice().sort((a, b) => a.seq - b.seq)
    const map = {}
    ;(state.chat[mealId] || []).forEach(x => { map[x.id] = x })
    entries.forEach(x => { map[x.id] = x })
    state.chat[mealId] = Object.keys(map).map(k => map[k]).sort((a, b) => a.seq - b.seq)
    let maxSeq = meal.chatLastSeq || 0
    entries.forEach(e => { if (e.seq > maxSeq) maxSeq = e.seq })
    meal.chatLastSeq = maxSeq
  })
}

// 合并后端评价：opts.dropMockDishId 清掉该菜品本地演示评价；opts.replaceMine 替换「我的评价」列表
function replaceCatalog(catalog) {
  write(state=>{
    state.hallNames = state.hallNames || {}
    for (const h of [...state.halls,...catalog.halls]) state.hallNames[h.id]=h.name
    Object.assign(state,catalog)
    state.reviews = state.reviews.filter(r=>r.remote && !r.mine)
  })
}

function saveMine(owner,list) {
  write(state=>{ if (owner===state.remoteUserId) state.myReviews=list })
}

function mergeReviews(dishId,list) {
  write(state=>{state.reviews=state.reviews.filter(r=>r.dishId!==dishId).concat(list)})
}

module.exports = {
  replaceCatalog, saveMine, importMeals, importMessages, importNotifications, mergeReviews, syncRemoteUser, scheduleConflict, MEAL_DURATION, visible, unread, markChatRead, pinSeat, read, status, member, chatClosed, sendCode, login, signOut, certify, createMeal, join, attachWindow,
  selectWindow, leave, cancel, markRead, sendMessage, checkIn, setReminder, deliverReminders, addReview
}
