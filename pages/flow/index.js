// ========== 后端配置引入 ==========
const config = require('../../config.js')

const store = require('../../shared/store')
const time = require('../../shared/time')
const view = require('../../shared/view')
const api = require('../../shared/api')

const meeting = require('../../shared/meeting')
const pageTitles = {
  create: '发起饭局', detail: '饭局详情', chat: '饭局群聊', gather: '饭局集合', 'my-meals': '我的饭局',
  menu: '菜品与评价', dish: '菜品详情', 'pick-dish': '评价菜品', review: '写评价', 'my-reviews': '我的评价',
  messages: '消息', reminder: '开饭提醒', login: '登录饭搭子', verification: '校园认证',
  credit: '我的信用'
}
const minePages = ['my-meals', 'my-reviews', 'messages', 'verification', 'credit']
const mealPages = ['detail', 'chat', 'gather', 'reminder', 'pick-dish']
const remindOptions = [{ id: 10, text: '开饭前 10 分钟' }, { id: 30, text: '开饭前 30 分钟' }, { id: 0, text: '不提醒' }]
const starOptions = [1, 2, 3, 4, 5]
const checkTypes = ['学生证', '校园卡']
const starText = ['', '不太满意', '还有改进空间', '还可以', '很好吃', '非常好吃']
const readEvents = { detail: 'detail', join: 'detail', cancel: 'detail', reminder: 'gather', cert: 'verification' }

function conflictText(state, startsAt) {
  const other = store.scheduleConflict(state, startsAt)
  if (!other) return ''
  const end = other.startsAt + store.MEAL_DURATION
  const until = time.isoDate(end) === time.isoDate(other.startsAt) ? time.clock(end) : '次日 ' + time.clock(end)
  return '与「' + other.name + '」时间重叠（' + time.slotTime(other.startsAt, true) + ' 至 ' + until + '）。两场饭局的开始时间需至少相隔 75 分钟。'
}

Page({
  data: {
    screen: '', title: '', active: '', sheet: '', modal: '',
    profile: null, meal: null, dish: null, chats: [], documentKinds: checkTypes, starOptions,
    dishes: [], reviews: [], halls: [], windows: [], activeMeals: [], history: [],
    historyTab: 'joined', currentOnly: false, messageTab: 'all', menuHall: 'lishan', menuWindow: 'all',
    sortReview: 'newest', selectedDish: '', selectedWindow: '',
    form: { name: '周五中午一起吃鸡腿', date: time.isoDate(time.nextDay(5, 12, 10)), time: '12:10', hallId: 'lishan', windowId: 'crispy', spot: '三楼楼梯口', capacity: 4, notes: '' },
    windowDraft: { hallId: '', hallName: '', floor: '三楼', name: '' },
    remindOptions, remindChoice: 10, rememberSaved: false,
    reviewForm: { stars: 0, text: '', photos: [] }, starLabel: '',
    documentKind: '学生证', documentPhoto: '', phone: '', code: '', cooldown: 0, smsSent: false, loginError: '',
    groups:meeting.groups, group:0, lateOptions:meeting.minutes, late:5, checked: '', dialog: null, from: ''
  },

  onLoad(options) {
    this.params = options
    this._alive = true
    const screen = pageTitles[options.screen] ? options.screen : 'menu'
    const state = store.read()
    const patch = { screen, title: pageTitles[screen], active: minePages.includes(screen) || options.from === 'mine' ? 'mine' : '', from: options.from || '' }
    if (screen === 'create') {
      patch.form = {...this.data.form,date:time.isoDate(time.nextDay(5,12,10)),point:null,spot:''}
    }
    if (screen === 'my-meals') patch.historyTab = options.tab === 'hosting' ? 'hosting' : 'joined'
    if (screen === 'menu' && options.hall) patch.menuHall = options.hall
    if (screen === 'pick-dish') patch.selectedDish = options.dish || ''
    if (screen === 'reminder' && state.profile) {
      const previous = state.reminders.find(r => r.mealId === options.id && r.userId === state.profile.id)
      if (previous) patch.remindChoice = previous.minutes
    }
    if (screen === 'detail' && options.published === '1') patch.modal = 'created'
    this.setData(patch)
  },

  onShow() {
    // 先确认当前 token 是哪个账号（切账号会自动清掉上一个账号的后端缓存）
    this.dishSyncedAt = this.myReviewsSyncedAt = 0
    api.syncIdentity(() => {
      if (!['create','dish','menu','review','pick-dish','detail','chat','my-reviews'].includes(this.data.screen)) { this.refresh(); return }
      api.syncCatalog(ok=>this.refreshCatalog(ok))
    })

    if (this.data.screen === 'login') this.clockTick()
    if (mealPages.includes(this.data.screen)) {
      clearInterval(this.tick)
      this.tick = setInterval(()=>{
        const m=this.data.meal
        if(m && (store.status(m)!==m.status || store.chatClosed(m)!==m.chatClosed)){
          this.closeSheet()
          this.refresh()
        } else if (m && m.remoteUserId && (this.data.screen==='chat' || this.data.screen==='gather')) {
          // 双账号实时同步：群聊/集合页每 5 秒拉一次后端最新消息、集合牌和置顶
          this.remoteSyncedAt = 0
          this.syncRemoteMeal(String(this.params.id), true)
        }
      }, 5000)
    }
    if(this.data.screen==='chat') this.scrollChat()
  },

  onHide() { clearInterval(this.tick); this.stopClock() },
  onUnload() { this._alive = false; clearInterval(this.tick); this.stopClock() },

  refresh() {
    store.deliverReminders()
    const state = store.read()
    const screen = this.data.screen
    const patch = { profile: state.profile, halls: state.halls, windows: state.windows.map(w => view.windowView(state, w)) }

    // ========== 我的饭局：先显示本地数据，再拉后端合并进来 ==========
    if (screen === 'my-meals') {
      // 先把用户信息等基础数据设置上，避免页面判断为未登录
      this.setData(patch)
      // 先渲染本地数据（包括之前本地发起的饭局）
      this.setData(this.personalMeals(state))

      const api2 = this.data.historyTab === 'hosting'
        ? '/api/me/parties/created'
        : '/api/me/parties/joined'

      wx.request({
        url: config.baseUrl + api2,
        method: 'GET',
        header: { 'Authorization': 'Bearer ' + config.testToken },
        data: { includeHistory: !this.data.currentOnly },
        success: res => {
          if (res.statusCode === 200 && res.data && res.data.code === 'OK') {
            const page = res.data.data || {}
            const list = page.list || []
            // 把后端饭局同步进本地 store，再统一用本地渲染逻辑展示
            api.importOverview(list, { tab: this.data.historyTab })
            this.setData(this.personalMeals(store.read()))
          }
        }
      })
      return
    }

    if (mealPages.includes(screen)) {
      const md = this.mealData(state)
      Object.assign(patch, md)
      const partyId = String(this.params.id || '')
      const entry = state.meals.find(m => m.id === this.params.id)
      // 切账号后旧缓存被清掉时，详情页直接从后端重新拉一次
      if (!md.meal && /^\d+$/.test(partyId) && !this.fetchingDetail) {
        this.fetchRemoteDetail(partyId)
      } else if (entry && entry.remoteStatus !== undefined && /^\d+$/.test(partyId)) {
        // 集合/群聊页：每次都从后端拉最新集合牌、置顶、成员进度和消息；其他页缺集合牌时补拉详情
        const needChat = screen === 'chat' || screen === 'gather'
        const needDetail = needChat || !entry.sign
        if (needDetail && !this.syncingRemote && Date.now() - (this.remoteSyncedAt || 0) > 1500) {
          this.syncRemoteMeal(partyId, needChat)
        }
      }
    }
    // 开饭提醒页：从后端读取本人当前提醒设置
    if (screen === 'reminder' && state.remoteUserId) {
      const entry = state.meals.find(m => m.id === this.params.id)
      if (entry && entry.remoteStatus !== undefined && !this.reminderFetched) {
        this.reminderFetched = true
        wx.request({
          url: config.baseUrl + '/api/parties/' + this.params.id + '/meal-reminder',
          method: 'GET',
          header: { 'Authorization': 'Bearer ' + config.testToken },
          success: res => {
            if (res.statusCode === 200 && res.data && res.data.code === 'OK' && res.data.data) {
              this.setData({ remindChoice: Number(res.data.data.minutes) || 0 })
            }
          }
        })
      }
    }
    if (screen === 'create') Object.assign(patch, this.createData(state))
    if (screen === 'credit') Object.assign(patch, this.personalMeals(state))
    if (['menu', 'dish', 'review', 'my-reviews', 'pick-dish'].includes(screen)) {
      Object.assign(patch, this.dishData(state))
      // 菜品详情/写评价：拉后端「已审核通过」的评价（本地演示评价不再展示）
      if ((screen === 'dish' || screen === 'review') && state.remoteUserId && api.dishBackendId(this.params.id)) {
        if (!this.dishSyncing && Date.now() - (this.dishSyncedAt || 0) > 1200) {
          this.dishSyncing = true
          this.dishSyncedAt = Date.now()
          api.syncDishReviews(this.params.id, this.data.sortReview, () => { this.dishSyncing = false; this.refresh() })
        }
      }
      // 我的评价：拉后端全部状态（待审核/通过/驳回/隐藏）
      if (screen === 'my-reviews' && state.remoteUserId) {
        if (!this.myReviewsSyncing && Date.now() - (this.myReviewsSyncedAt || 0) > 1200) {
          this.myReviewsSyncing = true
          this.myReviewsSyncedAt = Date.now()
          api.syncMyReviews(() => { this.myReviewsSyncing = false; this.refresh() })
        }
      }
    }
    if (screen === 'messages') {
      Object.assign(patch, this.messageData(state))
      // 从后端同步站内消息（开饭提醒、认证审核结果等）
      if (!this.syncingNotices && Date.now() - (this.noticeSyncedAt || 0) > 1500) {
        this.syncingNotices = true
        this.noticeSyncedAt = Date.now()
        api.syncNotifications(() => { this.syncingNotices = false; this.refresh() })
      }
    }
    
    this.setData(patch)
  },

  fetchRemoteDetail(partyId) {
    this.fetchingDetail = true
    const isChat = this.data.screen === 'chat' || this.data.screen === 'gather'
    this.syncRemoteMeal(partyId, isChat, () => { this.fetchingDetail = false })
  },

  // 从后端同步一条后端饭局的详情（集合牌/成员进度/置顶/窗口），withMessages=true 时再拉群聊消息
  syncRemoteMeal(partyId, withMessages, done) {
    if (this.syncingRemote) return
    this.syncingRemote = true
    this.remoteSyncedAt = Date.now()
    const finish = () => { this.syncingRemote = false; if (done) done() }
    wx.request({
      url: config.baseUrl + '/api/parties/' + partyId,
      method: 'GET',
      header: { 'Authorization': 'Bearer ' + config.testToken },
      success: res => {
        if (res.statusCode === 200 && res.data && res.data.code === 'OK' && res.data.data) {
          api.importDetail(res.data.data)
          if (!withMessages) { finish(); this.refresh(); return }
          wx.request({
            url: config.baseUrl + '/api/parties/' + partyId + '/messages',
            method: 'GET',
            header: { 'Authorization': 'Bearer ' + config.testToken },
            data: { limit: 50 },
            success: mres => {
              if (mres.statusCode === 200 && mres.data && mres.data.code === 'OK') {
                api.importMessages(partyId, (mres.data.data || {}).list || [])
              }
              finish(); this.refresh()
            },
            fail: () => { finish(); this.refresh() }
          })
        } else { finish() }
      },
      fail: finish
    })
  },

  mealData(state) {
    const entry = state.meals.find(m => m.id === this.params.id)
    if (!entry) return { meal: null }
    const meal = view.mealView(state, entry)
    const userId = state.profile ? state.profile.id : ''
    const chats = (this.data.screen==='chat'?store.visible(state,entry):[]).map(m => ({ ...m, own: m.userId === userId, initial: m.name[0], clock: time.clock(m.time) }))
    const checked = state.checkins.find(m => m.mealId === meal.id && m.userId === userId)
    const selectedWindow = this.data.selectedWindow || (meal.windows.find(w => w.picked) || meal.windows[0] || {}).id || ''
    if(this.data.screen==='chat' && store.unread(state,entry)) store.markChatRead(meal.id,meal.chatLastSeq)
    meal.members.forEach(m=>{
      const check=state.checkins.find(x=>x.mealId===meal.id && x.userId===m.userId)
      m.progress=check ? (check.action==='arrived'?'已到达':'已出发'):(m.arrivedAt?'已到达':(m.departedAt?'已出发':'未出发'))
    })
    const arrived=meal.members.filter(m=>m.progress==='已到达').length
    const source=meal.pin && meal.sign && (state.chat[meal.id]||[]).find(m=>m.id===meal.pin.messageId)
    const pinned=source ? {...source,clock:time.clock(source.time)} : null
    const conflict = !meal.joined && meal.status === "open" ? conflictText(state, meal.startsAt) : ""
    return { conflict, meal, chats, selectedWindow, checked: checked ? checked.action : '', arrived,pinned:pinned||null }
  },

  refreshCatalog(ok) {
    if (this.data.screen==='create') {
      const state=store.read(), form=this.data.form
      const win=ok && (state.windows.find(w=>w.id===form.windowId && w.hallId===form.hallId)||state.windows[0])
      if (!win) { view.toast('暂无可用窗口，请稍后重试'); return }
      let point=form.point
      try { api.buildPoint(form) } catch (_) {
        point=meeting.picker(state,win.hallId,{floor:win.floor,kind:'公共设施',distance:'旁边'}).point
      }
      this.setData({form:{...form,hallId:win.hallId,windowId:win.id,point,spot:point.label}})
    }
    this.refresh()
  },

  createData(state) {
    const hall = state.halls.find(h => h.id === this.data.form.hallId)
    const choices = state.windows.filter(w => w.hallId === this.data.form.hallId).map(w => view.windowView(state, w))
    const conflict = conflictText(state, time.fromInput(this.data.form.date, this.data.form.time))
    return { conflict, formHall: hall, formWindows: choices, formWindow: choices.find(w => w.id === this.data.form.windowId), today: time.isoDate(Date.now()) }
  },

  personalMeals(state) {
    if (!state.profile) return { activeMeals: [], history: [], creditEntries: [] }
    // 连上后端后，「我的饭局」只显示后端同步的饭局（本地演示饭局只留在首页/广场，避免切账号后混进来）
    const pool = state.remoteUserId ? state.meals.filter(m => m.remoteStatus !== undefined) : state.meals
    const meals = pool.map(m => view.mealView(state, m)).filter(m => this.data.historyTab === 'hosting' ? m.hosting : m.joined || m.left)
    const current = m => !m.left && ['open', 'full', 'running'].includes(m.status)
    const creditEntries = state.meals.filter(m => m.exits.some(exit => exit.userId === state.profile.id)).map(m => {
      const exit = m.exits.find(x => x.userId === state.profile.id)
      return { id: m.id, title: m.name, when: time.slotTime(exit.at, true), text: exit.late ? '临近开饭退出' : '提前退出', tag: '已记录' }
    })
    return { activeMeals: meals.filter(current), history: this.data.currentOnly ? [] : meals.filter(m => !current(m)), creditEntries }
  },

  dishData(state) {
    const screen = this.data.screen
    if (screen === 'my-reviews') {
      // 只展示后端返回的评价（含待审核状态），不再混本地演示评价
      const mine = state.profile && state.myReviews || []
      return { reviews: mine.map(r => {
        const local = state.dishes.find(d => d.id === r.dishId)
        return { ...view.reviewView(r), available:!!local, dishName: (local && local.name) || r.dishName || '菜品' }
      }) }
    }
    if (screen === 'dish' || screen === 'review') {
      const item = state.dishes.find(d => d.id === this.params.id)
      const dish = item ? view.dishView(state, item) : null
      const mapped = Boolean(api.dishBackendId(this.params.id))
      // 已接后端的菜品只展示审核通过的后端评价；未接后端的演示菜品沿用本地数据
      const entries = dish ? state.reviews.filter(r => r.dishId === dish.id && (!mapped || (r.remote && r.state === 'approved'))).slice() : []
      entries.sort((a, b) => this.data.sortReview === 'rating' ? b.stars - a.stars || b.createdAt - a.createdAt : b.createdAt - a.createdAt)
      if (dish) {
        const total = entries.reduce((sum, r) => sum + r.stars, 0)
        dish.count = entries.length
        dish.rating = entries.length ? (total / entries.length).toFixed(1) : ''
      }
      // 菜品详情是公开评价列表，不显示「已通过」这类个人审核状态
      return { dish, reviews: entries.map(r => ({ ...view.reviewView(r), stateText: '' })) }
    }
    if (screen === 'pick-dish') {
      const meal = state.meals.find(m => m.id === this.params.id)
      const dishWindowIds = new Set(meal ? meal.windowIds : [])
      const options = state.dishes.map(d => view.dishView(state, d))
      options.sort((a, b) => Number(dishWindowIds.has(b.windowId)) - Number(dishWindowIds.has(a.windowId)))
      return { dishes: options, selectedDish: this.data.selectedDish || (options[0] || {}).id || '' }
    }
    const dishes = state.dishes.map(d => view.dishView(state, d)).filter(d => (this.data.menuHall === 'all' || d.hallId === this.data.menuHall) && (this.data.menuWindow === 'all' || d.windowId === this.data.menuWindow))
    return { dishes, menuHallName: (state.halls.find(h => h.id === this.data.menuHall) || {}).name || '全部食堂',
      menuWindowName: (state.windows.find(w => w.id === this.data.menuWindow) || {}).name || '全部窗口',
      menuWindows: state.windows.filter(w => this.data.menuHall === 'all' || w.hallId === this.data.menuHall).map(w => view.windowView(state, w)) }
  },

  messageData(state) {
    const userId = state.profile && state.profile.id
    if (!userId) return { notifications: [], threads: [] }
    const notifications = state.notifications.filter(n => n.ownerId === userId).map(n => ({ ...n, when: time.slotTime(n.time) }))
    const threads = state.meals.filter(m=>store.member(m,state.profile) && !store.chatClosed(m))
      .map(m=>{
        const recent=store.visible(state,m).slice(-1)[0]
        const stamp=recent?recent.time:store.member(m,state.profile).joinedAt
        return {id:m.id,title:m.name,stamp,unread:store.unread(state,m),when:time.slotTime(stamp),
          body:recent?recent.name+'：'+recent.text:'已加入本场饭局，点击查看群聊'}
      }).sort((a,b)=>b.stamp-a.stamp)
    return { notifications, threads }
  },

  start(screen,options={},replace=false) {
    if(['chat','gather'].includes(screen) && ['chat','gather'].includes(this.data.screen)){
      const prev=getCurrentPages().slice(-2,-1)[0]
      if(prev && prev.data.screen===screen && prev.params.id===options.id) return wx.navigateBack()
    }
    view.flow(screen,options,replace)
  },

  closeSheet() { this.setData({ sheet: '' }) },
  closeModal() { this.setData({ modal: '', dialog: null }) },
  noop() {},
  openSheet(e) { this.setData({ sheet: e.currentTarget.dataset.sheet }) },
  onInput(e) {
    const key = e.currentTarget.dataset.key
    this.setData({ [key]: e.detail.value })
    if (key === 'form.date' || key === 'form.time') this.refresh()
  },
  onChoice(e) { this.setData({ [e.currentTarget.dataset.key]: e.currentTarget.dataset.id }) },
  go(e) { this.start(e.currentTarget.dataset.screen, { id: e.currentTarget.dataset.id, from: e.currentTarget.dataset.from, hall: e.currentTarget.dataset.hall }) },
  openDish(e) { this.start('dish', { id: e.currentTarget.dataset.id }) },
  openMeal(e) { this.start('detail', { id: e.currentTarget.dataset.id, from: 'mine' }) },
  openMyMeals(e) { this.closeModal(); this.start('my-meals', { tab: e.currentTarget.dataset.tab }) },
  openSquare() { view.tab('square') },
  openMine() { view.tab('mine') },

  safe(action, success) {
    try {
      const result = action()
      if (success) success(result)
      else this.refresh()
    } catch (e) { view.error(e, { screen: this.data.screen, id: this.params.id }) }
  },

  step(e) {
    const capacity = Math.max(2, Math.min(6, this.data.form.capacity + Number(e.currentTarget.dataset.step)))
    this.setData({ 'form.capacity': capacity })
  },

  chooseFormHall(e) {
    const hallId = this.data.halls[Number(e.detail.value)].id
    if (hallId === this.data.form.hallId) return
    const w = this.data.windows.find(i => i.hallId === hallId)
    this.setData({ 'form.hallId': hallId, 'form.point':null, 'form.spot':'', 'form.windowId': w ? w.id : '' })
    this.refresh()
  },

  chooseFormWindow(e) {
    const window = this.data.formWindows[Number(e.detail.value)]
    if (window) { this.setData({ 'form.windowId': window.id }); this.refresh() }
  },

  // ========== 发起饭局：请求体格式对齐后端 CreatePartyRequest ==========
  publish() {
    if (this.publishing) return
    const form = this.data.form
    let payload
    try { payload = api.buildCreatePayload(form) } catch(e) { view.toast(e.message); return }
    this.publishing = true
    wx.showLoading({ title: '发布中' })
    wx.request({
      url: config.baseUrl + '/api/parties',
      method: 'POST',
      header: {
        'Authorization': 'Bearer ' + config.testToken,
        'content-type': 'application/json'
      },
      data: payload,
      success: res => {
        wx.hideLoading()
        this.publishing = false
        const data = res.data || {}
        if ((res.statusCode === 200 || res.statusCode === 201) && data.code === 'OK') {
          const detail = data.data || {}
          const id = detail.partyId || detail.id
          this.publishedMealId = id
          // 把后端返回的饭局写进本地 store，详情页才能用本地渲染逻辑打开
          api.importDetail(detail)
          wx.showToast({ title: '发布成功', icon: 'success' })
          this.start('detail', { id: id, published: 1 }, true)
        } else {
          const err = data.data && data.data.errors && data.data.errors[0]
          const msg = (err && err.message) || data.message || '发布失败'
          wx.showToast({ title: msg, icon: 'none' })
        }
      },
      fail: () => {
        wx.hideLoading()
        this.publishing = false
        wx.showToast({ title: '网络连接失败', icon: 'none' })
      }
    })
  },

  openWindows() {
    const meal = this.data.meal
    this.setData({ sheet: 'windows', addHall: false, windowDraft: { hallId: meal.hallId, hallName: '', floor: '三楼', name: '' } })
  },

  openNewWindow() {
    this.setData({ sheet: 'add-window', addHall: false, windowDraft: { hallId: this.data.meal.hallId, hallName: '', floor: '三楼', name: '' } })
  },

  chooseDraftHall(e) { this.setData({ 'windowDraft.hallId': this.data.halls[Number(e.detail.value)].id }) },
  addNewHall() { this.setData({ addHall: true, 'windowDraft.hallId': '' }) },
  pickWindow(e) { this.setData({ selectedWindow: e.currentTarget.dataset.id }) },

  chooseListedWindow(e) {
    this.setData({ selectedWindow: e.currentTarget.dataset.id })
    this.confirmWindow()
  },

  useWindow(windowId) {
    this.setData({ selectedWindow: windowId })
    if (this.data.meal.joined) {
      this.safe(() => store.selectWindow(this.data.meal.id, windowId), () => { this.closeSheet(); this.refresh(); view.toast('已更新计划窗口') })
    } else {
      this.refresh()
      this.setData({ sheet: 'join' })
    }
  },

  confirmWindow() {
    if (!this.data.selectedWindow) { view.toast('请先选择一个窗口'); return }
    this.safe(() => store.attachWindow(this.data.meal.id, this.data.selectedWindow), id => this.useWindow(id))
  },

  saveNewWindow() {
    this.safe(() => store.attachWindow(this.data.meal.id, '', this.data.windowDraft), id => this.useWindow(id))
  },

  joinPrompt() {
    if (!this.data.selectedWindow) { this.openWindows(); return }
    this.setData({ sheet: 'join' })
  },

  joinMeal() {
    const meal = this.data.meal || {}
    const windowId = this.data.selectedWindow || (meal.windows && meal.windows[0] && meal.windows[0].id)
    // 后端同步过来的饭局：真正调用 POST /api/parties/{id}/members
    if (meal.remoteUserId) {
      if (!windowId) { view.toast('请先选择计划去的窗口'); return }
      wx.showLoading({ title: '加入中' })
      wx.request({
        url: config.baseUrl + '/api/parties/' + meal.id + '/members',
        method: 'POST',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: { stallId: api.stallIdOfWindow(windowId) },
        success: res => {
          wx.hideLoading()
          const data = res.data || {}
          if ((res.statusCode === 200 || res.statusCode === 201) && data.code === 'OK') {
            const d = data.data || {}
            const st = store.read()
            const p = st.profile || { id: 'demo', name: '我' }
            // 本地同步：把当前用户加进成员，人数和状态按后端返回更新
            store.importMeals([{
              id: meal.id, name: meal.name, startsAt: meal.startsAt, capacity: meal.capacity,
              remoteStatus: api.statusFromBackend(d.status), cancelled: false,
              remoteMemberCount: d.memberCount || 0,
              members: [{ userId: p.id, name: p.name, windowId }],
              remoteUserId: st.remoteUserId
            }])
            this.closeSheet()
            this.refresh()
            this.setData({ modal: 'joined' })
          } else {
            view.toast(data.message || '加入失败')
          }
        },
        fail: () => { wx.hideLoading(); view.toast('网络连接失败') }
      })
      return
    }
    this.safe(() => store.join(this.data.meal.id, this.data.selectedWindow), joined => {
      this.closeSheet(); this.refresh()
      if (joined) this.setData({ modal: 'joined' })
    })
  },

  previewMeeting() {
    if(this.data.meal.sign) return this.start('gather',{id:this.params.id})
    this.setData({sheet:'preview'})
  },

  openChat() {
    this.closeModal()
    this.start('chat', { id: this.data.meal.id })
  },

  showExit(e) {
    const id = e.currentTarget.dataset.id || (this.data.meal || {}).id
    const state = store.read(), match = state.meals.find(m => m.id === id)
    if (!match) return
    const meal = view.mealView(state, match)
    const kind = e.currentTarget.dataset.kind || 'leave'
    this.setData({ modal: 'manage', dialog: { id, kind, late: meal.late } })
  },

  confirmManage() {
    const { id, kind } = this.data.dialog
    const target = store.read().meals.find(m => m.id === id)
    // 后端同步过来的饭局：真正调用后端取消 / 退出接口，否则后端状态不变，两个账号都会继续显示
    if (target && target.remoteStatus !== undefined) {
      const isCancel = kind === 'cancel'
      wx.showLoading({ title: isCancel ? '取消中' : '退出中' })
      wx.request({
        url: config.baseUrl + '/api/parties/' + id + (isCancel ? '/cancel' : '/members/me'),
        method: isCancel ? 'POST' : 'DELETE',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: {},
        success: res => {
          wx.hideLoading()
          const data = res.data || {}
          if ((res.statusCode === 200 || res.statusCode === 201) && data.code === 'OK') {
            const d = data.data || {}
            const st = store.read()
            const count = d.memberCount !== undefined ? d.memberCount : Math.max(0, (target.remoteMemberCount || 1) - (isCancel ? 0 : 1))
            store.importMeals([{
              id: target.id, name: target.name, startsAt: target.startsAt, capacity: target.capacity,
              remoteStatus: isCancel ? 'cancelled' : api.statusFromBackend(d.status || 'RECRUITING'),
              cancelled: isCancel,
              remoteMemberCount: count,
              members: isCancel ? undefined : [],
              remoteUserId: st.remoteUserId
            }])
            this.closeModal()
            this.setData({ currentOnly: false })
            this.refresh()
            view.toast(isCancel ? '饭局已取消' : '已退出饭局，可在历史记录中查看')
          } else {
            view.toast(data.message || '操作失败')
          }
        },
        fail: () => { wx.hideLoading(); view.toast('网络连接失败') }
      })
      return
    }
    this.safe(() => (kind === 'cancel' ? store.cancel(id) : store.leave(id)), () => {
      this.closeModal()
      this.setData({ currentOnly: false })
      this.refresh()
      view.toast(kind === 'cancel' ? '饭局已取消' : '已退出饭局，可在历史记录中查看')
    })
  },

  toggleCurrent(e) { this.setData({ currentOnly: e.detail.value }) },
  changeHistory(e) { this.setData({ historyTab: e.currentTarget.dataset.id, currentOnly: false }); this.refresh() },

  showSign() {
    this.refresh()
    if(this.data.meal.sign) this.setData({sheet:'sign'})
  },

  openPosition() {
    const {screen,form,meal}=this.data
    const state=store.read()
    const hallId=screen==='create'?form.hallId:meal.hallId
    const draft=screen==='create'?form.point:{floor:meal.point && meal.point.floor}
    this.safe(()=>meeting.picker(state,hallId,draft||{}),picker=>this.setData({sheet:'position',picker}))
  },

  pickPart(e) {
    const {key,value}=e.currentTarget.dataset
    const point={...this.data.picker.point}
    if(key==='tags'){
      const tags=point.tags.filter(t=>t!==value && !(value.endsWith('桌') && t.endsWith('桌')))
      if(!point.tags.includes(value)) tags.push(value)
      point.tags=tags
    }else{
      if(['floor','kind'].includes(key) && point[key]!==value) point.anchorId=''
      point[key]=point[key]===value && ['direction','distance'].includes(key)?'':value
    }
    this.safe(()=>meeting.picker(store.read(),point.hallId,point),picker=>this.setData({picker}))
  },

  confirmPoint() {
    const point=this.data.picker.point
    if(this.data.screen==='create'){
      this.setData({'form.point':point,'form.spot':[point.label,point.detail].filter(Boolean).join(' · '),sheet:''})
    }else this.postQuick('LOCATION',point)
  },

  pickQuick(e) {
    const code=e.currentTarget.dataset.code
    if(code==='G1_5') return this.setData({sheet:'late',late:5})
    this.postQuick(code)
  },

  sendLate(){ this.postQuick('G1_5',Number(this.data.late)) },

  postQuick(code,value) {
    const state = store.read()
    const entry = state.meals.find(m => m.id === this.params.id)
    // 后端饭局：快捷消息/迟到/位置分享都走 POST /api/parties/{id}/messages
    if (entry && entry.remoteStatus !== undefined) {
      let payload
      try { payload = api.buildSendPayload(code, value, entry.hallId, (entry.windowIds || [])[0]) } catch(e) { view.toast(e.message); return }
      wx.request({
        url: config.baseUrl + '/api/parties/' + this.params.id + '/messages',
        method: 'POST',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: payload,
        success: res => {
          const data = res.data || {}
          if ((res.statusCode === 200 || res.statusCode === 201) && data.code === 'OK') {
            this.closeSheet()
            this.remoteSyncedAt = 0
            this.syncRemoteMeal(this.params.id, true, () => {
              if (this.data.screen !== 'chat') this.start('chat', { id: this.params.id })
            })
          } else {
            view.toast(data.message || '发送失败')
          }
        },
        fail: () => view.toast('网络连接失败')
      })
      return
    }
    this.safe(()=>store.sendMessage(this.params.id,code,value),()=>{
      this.closeSheet()
      this.refresh()
      if(this.data.screen==='chat') this.scrollChat()
      else this.start('chat',{id:this.params.id})
    })
  },

  inspectPoint(e) {
    const id=e.currentTarget.dataset.id
    const selected=this.data.pinned && this.data.pinned.id===id ? this.data.pinned : this.data.chats.find(m=>m.id===id)
    if(selected && selected.point) this.setData({sheet:'inspect',selected})
  },

  pinSeat() {
    const selected = this.data.selected || {}
    const state = store.read()
    const entry = state.meals.find(m => m.id === this.params.id)
    // 后端饭局：置顶走 PUT /api/parties/{id}/seat-pin { messageSeq }
    if (entry && entry.remoteStatus !== undefined && selected.seq) {
      wx.request({
        url: config.baseUrl + '/api/parties/' + this.params.id + '/seat-pin',
        method: 'PUT',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: { messageSeq: String(selected.seq) },
        success: res => {
          const data = res.data || {}
          if (res.statusCode === 200 && data.code === 'OK') {
            this.closeSheet()
            this.remoteSyncedAt = 0
            this.syncRemoteMeal(this.params.id, true, () => view.toast('已置顶为最新座位'))
          } else {
            view.toast(data.message || '置顶失败')
          }
        },
        fail: () => view.toast('网络连接失败')
      })
      return
    }
    this.safe(()=>store.pinSeat(this.params.id,this.data.selected.id),()=>{
      this.closeSheet()
      this.refresh()
      view.toast('已置顶为最新座位')
    })
  },

  scrollChat() {
    if (this.data.chats.length) this.setData({ chatAnchor: 'chat-' + this.data.chats[this.data.chats.length - 1].id })
  },

  checkIn(e) {
    const value = e.currentTarget.dataset.action
    const state = store.read()
    const entry = state.meals.find(m => m.id === ((this.data.meal || {}).id))
    if (entry && entry.remoteStatus !== undefined) {
      const payload = api.buildSendPayload(value === 'going' ? 'G0_0' : 'G0_1', null, entry.hallId, (entry.windowIds || [])[0])
      wx.request({
        url: config.baseUrl + '/api/parties/' + entry.id + '/messages',
        method: 'POST',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: payload,
        success: res => {
          const data = res.data || {}
          if ((res.statusCode === 200 || res.statusCode === 201) && data.code === 'OK') {
            this.remoteSyncedAt = 0
            this.syncRemoteMeal(entry.id, true, () => view.toast(value === 'going' ? '已通知群成员出发' : '已通知群成员到场'))
          } else {
            view.toast(data.message || '操作失败')
          }
        },
        fail: () => view.toast('网络连接失败')
      })
      return
    }
    this.safe(() => store.checkIn(this.data.meal.id, value), () => { this.refresh(); view.toast(value === 'going' ? '已通知群成员出发' : '已通知群成员到场') })
  },

  chooseMenu(e) {
    const { field, id } = e.currentTarget.dataset
    const patch = field === 'hall' ? { menuHall: id, menuWindow: 'all', sheet: '' } : { menuWindow: id, sheet: '' }
    this.setData(patch); this.refresh()
  },

  changeSort() {
    this.setData({ sortReview: this.data.sortReview === 'newest' ? 'rating' : 'newest' })
    this.refresh()
  },

  reviewDish(e) {
    const selected = e.currentTarget.dataset.id || this.data.selectedDish || (this.data.dish || {}).id
    if (!selected) return
    const meal = this.data.screen === 'pick-dish' || this.data.screen === 'detail' ? this.params.id : ''
    this.start('review', { id: selected, meal:e.currentTarget.dataset.party || meal })
  },

  selectRating(e) {
    const stars = Number(e.currentTarget.dataset.id)
    this.setData({ 'reviewForm.stars': stars, starLabel: starText[stars] })
  },

  async attachReviewPhotos() {
    const count = 3 - this.data.reviewForm.photos.length
    if (count <= 0) return
    try {
      const selected = await view.choosePhotos(count)
      if (!this._alive || !selected.length) return
      this.setData({ 'reviewForm.photos': [...this.data.reviewForm.photos, ...selected].slice(0, 3) })
    } catch (e) { view.toast(e.message) }
  },

  removePhoto(e) {
    const idx = Number(e.currentTarget.dataset.index)
    this.setData({ 'reviewForm.photos': this.data.reviewForm.photos.filter((p, i) => i !== idx) })
  },

  showReviewPhoto(e) {
    const { src, all } = e.currentTarget.dataset
    if (src) wx.previewImage({ current: src, urls: all && all.length ? all : [src] })
  },

  async submitReview() {
    if (this.submitting) return
    if (!this.data.profile || this.data.profile.campus.state !== 'approved') {
      view.error({ code: this.data.profile ? 'campus' : 'login' }); return
    }
    if (!this.data.reviewForm.stars) { view.toast('请先为菜品打星'); return }
    if (!this.data.reviewForm.text.trim()) { view.toast('请填写评价内容'); return }
    if (this.reviewSent) return
    const backendDishId = api.dishBackendId(this.params.id)
    if (!backendDishId) { view.toast('这道菜暂未接入后端评价，请评价香酥鸡腿饭/蜜汁鸡翅/番茄鸡蛋饭'); return }
    const form = this.data.reviewForm
    this.submitting = true
    wx.showLoading({ title: '提交中' })
    try {
      // 1) 评价附图逐张上传：POST /api/food/images?purpose=REVIEW
      const photos = []
      for (const path of form.photos) {
        photos.push(await api.uploadFoodImage('REVIEW', path))
      }
      const mealParam = this.params.meal
      const partyId = /^\d+$/.test(String(mealParam || '')) ? Number(mealParam) : null
      const requestId = 'rv' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
      // 2) 提交评价：POST /api/food/review（后端生成 PENDING，等管理端审核）
      await new Promise((resolve, reject) => {
        wx.request({
          url: config.baseUrl + '/api/food/review',
          method: 'POST',
          header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
          data: { requestId, dishId: Number(backendDishId), partyId, stars: Number(form.stars), text: form.text.trim(), photos },
          success: res => {
            const data = res.data || {}
            if (res.statusCode === 200 && data.code === 'OK') resolve(data.data || {})
            else reject(new Error(data.message || '提交失败'))
          },
          fail: () => reject(new Error('网络连接失败'))
        })
      })
      wx.hideLoading()
      if (!this._alive) return
      this.reviewSent = true
      this.dishSyncedAt = 0
      this.myReviewsSyncedAt = 0
      this.setData({ reviewForm: { stars: 0, text: '', photos: [] }, starLabel: '' })
      const previous = getCurrentPages().slice(-2, -1)[0]
      if (previous && previous.data.screen === 'dish' && previous.params.id === this.params.id) {
        wx.navigateBack()
      } else this.start('dish', { id: this.params.id }, true)
      view.toast('已提交，等待管理员审核')
    } catch (e) {
      wx.hideLoading()
      view.toast(e.message || '提交失败')
    } finally { this.submitting = false }
  },

  notice(e) {
    const id = e.currentTarget.dataset.id
    const state = store.read(), item = state.notifications.find(n => n.id === id)
    if (!item) return
    store.markRead(id)
    // 后端通知：同步标记已读
    if (/^\d+$/.test(String(id))) api.markNotificationRead(id)
    this.start(readEvents[item.kind] || 'detail', { id: item.mealId, from: 'mine' })
  },

  saveReminder() {
    if (this.data.rememberSaved) return
    const state = store.read()
    const entry = state.meals.find(m => m.id === this.params.id)
    if (entry && entry.remoteStatus !== undefined) {
      wx.request({
        url: config.baseUrl + '/api/parties/' + this.params.id + '/reminder',
        method: 'PUT',
        header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
        data: { minutes: Number(this.data.remindChoice) },
        success: res => {
          const data = res.data || {}
          if (res.statusCode === 200 && data.code === 'OK') {
            this.setData({ rememberSaved: true })
          } else {
            view.toast(data.message || '保存失败')
          }
        },
        fail: () => view.toast('网络连接失败')
      })
      return
    }
    this.safe(() => store.setReminder(this.params.id, this.data.remindChoice), () => this.setData({ rememberSaved: true }))
  },

  returnToMeal() {
    const previous = getCurrentPages().slice(-2, -1)[0]
    if (previous && previous.data.screen === 'detail' && previous.params.id === this.params.id) wx.navigateBack()
    else this.start('detail', { id: this.params.id, from: 'mine' }, true)
  },

  clockTick() {
    this.stopClock()
    const next = () => this.setData({ cooldown: Math.max(0, Math.ceil(((this.resendAt || 0) - Date.now()) / 1000)) })
    next()
    if (this.data.cooldown > 0) this.timer = setInterval(() => { next(); if (!this.data.cooldown) this.stopClock() }, 1000)
  },

  stopClock() { clearInterval(this.timer); this.timer = null },

  sendCode() {
    this.safe(() => store.sendCode(this.data.phone), value => {
      this.resendAt = value.resendAt
      this.setData({ smsSent: true, loginError: '' })
      this.clockTick()
    })
  },

  doLogin() {
    try {
      store.login(this.data.phone, this.data.code)
      if (getCurrentPages().length > 1) wx.navigateBack()
      else this.openMine()
    } catch (e) { this.setData({ loginError: e.message }) }
  },

  documentType(e) {
    const kind = e.currentTarget.dataset.kind
    if (kind !== this.data.documentKind) this.setData({ documentKind: kind, documentPhoto: '' })
  },

  renewDocument() { this.setData({ renewing: true, documentPhoto: '' }) },

  async chooseDocument() {
    if (!this.data.profile) { this.start('login'); return }
    try {
      const images = await view.choosePhotos(1)
      if (this._alive && images[0]) this.setData({ documentPhoto: images[0] })
    } catch (e) { view.toast(e.message) }
  },

  removeDocument() { this.setData({ documentPhoto: '' }) },

  submitDocument() {
    if (!this.data.documentPhoto) { view.toast('请先选择证件照片'); return }
    if (this.submittingDoc) return
    this.submittingDoc = true
    wx.showLoading({ title: '提交中' })
    const documentType = this.data.documentKind === '校园卡' ? 'CAMPUS_CARD' : 'STUDENT_ID'
    // 1) 上传证件照到后端：POST /api/food/images?purpose=CARD
    wx.uploadFile({
      url: config.baseUrl + '/api/food/images?purpose=CARD',
      filePath: this.data.documentPhoto,
      name: 'file',
      header: { 'Authorization': 'Bearer ' + config.testToken },
      success: up => {
        let parsed = {}
        try { parsed = JSON.parse(up.data || '{}') } catch (err) {}
        const key = parsed && parsed.data && parsed.data.objectKey
        if (up.statusCode === 200 && parsed.code === 'OK' && key) {
          // 2) 提交校园认证：POST /api/me/campus-verification
          wx.request({
            url: config.baseUrl + '/api/me/campus-verification',
            method: 'POST',
            header: { 'Authorization': 'Bearer ' + config.testToken, 'content-type': 'application/json' },
            data: { documentType: documentType, schoolName: '深圳大学', documentObjectKey: key },
            success: res => {
              wx.hideLoading(); this.submittingDoc = false
              const data = res.data || {}
              if (res.statusCode === 200 && data.code === 'OK') {
                this.setData({ documentPhoto: '', renewing: false })
                api.syncIdentity(() => this.refresh())
                view.toast('已提交，等待审核')
              } else {
                view.toast(data.message || '提交失败')
              }
            },
            fail: () => { wx.hideLoading(); this.submittingDoc = false; view.toast('网络连接失败') }
          })
        } else {
          wx.hideLoading(); this.submittingDoc = false
          view.toast((parsed && parsed.message) || '证件照片上传失败')
        }
      },
      fail: () => { wx.hideLoading(); this.submittingDoc = false; view.toast('照片上传失败') }
    })
  }
})
