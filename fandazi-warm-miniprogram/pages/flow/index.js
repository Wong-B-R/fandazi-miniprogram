const store = require('../../shared/store')
const time = require('../../shared/time')
const view = require('../../shared/view')

const meeting = require('../../shared/meeting')
const pageTitles = {
  create: '发起饭局', detail: '饭局详情', chat: '饭局群聊', gather: '饭局集合', 'my-meals': '我的饭局',
  menu: '菜品与评价', dish: '菜品详情', 'pick-dish': '评价菜品', review: '写评价', 'my-reviews': '我的评价',
  messages: '消息', reminder: '开饭提醒', login: '登录饭搭子', verification: '校园认证',
  credit: '我的信用', crowd: '食堂人流', 'crowd-report': '上报人流'
}
const minePages = ['my-meals', 'my-reviews', 'messages', 'verification', 'credit']
const mealPages = ['detail', 'chat', 'gather', 'reminder', 'pick-dish']
const remindOptions = [{ id: 10, text: '开饭前 10 分钟' }, { id: 30, text: '开饭前 30 分钟' }, { id: 0, text: '不提醒' }]
const starOptions = [1, 2, 3, 4, 5]
const checkTypes = ['学生证', '校园卡']
const starText = ['', '不太满意', '还有改进空间', '还可以', '很好吃', '非常好吃']
const readEvents = { detail: 'detail', join: 'detail', cancel: 'detail', reminder: 'gather', cert: 'verification' }

Page({
  data: {
    screen: '', title: '', active: '', sheet: '', modal: '', levels: view.levels,
    profile: null, meal: null, dish: null, chats: [], documentKinds: checkTypes, starOptions,
    dishes: [], reviews: [], halls: [], windows: [], activeMeals: [], history: [],
    historyTab: 'joined', currentOnly: false, messageTab: 'all', menuHall: 'lishan', menuWindow: 'all',
    crowdHall: 'lishan', crowdFloor: 'all', sortReview: 'newest', selectedDish: '', selectedWindow: '',
    form: { name: '周五中午一起吃鸡腿', date: time.isoDate(time.nextDay(5, 12, 10)), time: '12:10', hallId: 'lishan', windowId: 'crispy', spot: '三楼楼梯口', capacity: 4, notes: '' },
    windowDraft: { hallId: '', hallName: '', floor: '三楼', name: '' },
    remindOptions, remindChoice: 10, rememberSaved: false,
    crowdForm: { hallId: 'lishan', windowId: 'crispy', level: 'low' },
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
      const point = meeting.picker(state,'lishan',{kind:'公共设施',distance:'旁边'}).point
      patch.form = {...this.data.form,point,spot:point.label}
    }
    if (screen === 'my-meals') patch.historyTab = options.tab === 'hosting' ? 'hosting' : 'joined'
    if (screen === 'menu' && options.hall) patch.menuHall = options.hall
    if (screen === 'pick-dish') patch.selectedDish = options.dish || ''
    if (screen === 'crowd' && options.hall) patch.crowdHall = options.hall
    if (screen === 'crowd-report' && options.hall) {
      const w = state.windows.find(item => item.hallId === options.hall)
      patch.crowdForm = { hallId: options.hall, windowId: w ? w.id : '', level: 'low' }
    }
    if (screen === 'reminder' && state.profile) {
      const previous = state.reminders.find(r => r.mealId === options.id && r.userId === state.profile.id)
      if (previous) patch.remindChoice = previous.minutes
    }
    if (screen === 'review' && state.profile) {
      const previous = state.reviews.find(r => r.userId === state.profile.id && r.dishId === options.id && (r.mealId || '') === (options.meal || ''))
      if (previous) { patch.reviewForm = { stars: previous.stars, text: previous.text, photos: previous.photos }; patch.starLabel = starText[previous.stars] }
    }
    if (screen === 'detail' && options.published === '1') patch.modal = 'created'
    if (screen === 'dish' && options.posted === '1') patch.posted = true
    this.setData(patch)
  },
  onShow() {
    this.refresh()
    if (this.data.screen === 'login') this.clockTick()
    if (mealPages.includes(this.data.screen)) {
      clearInterval(this.tick)
      this.tick = setInterval(()=>{
        const m=this.data.meal
        if(m && (store.status(m)!==m.status || store.chatClosed(m)!==m.chatClosed)){
          this.closeSheet()
          this.refresh()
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
    if (mealPages.includes(screen)) Object.assign(patch, this.mealData(state))
    if (screen === 'create') Object.assign(patch, this.createData(state))
    if (screen === 'my-meals' || screen === 'credit') Object.assign(patch, this.personalMeals(state))
    if (['menu', 'dish', 'review', 'my-reviews', 'pick-dish'].includes(screen)) Object.assign(patch, this.dishData(state))
    if (screen === 'messages') Object.assign(patch, this.messageData(state))
    if (screen === 'crowd' || screen === 'crowd-report') Object.assign(patch, this.crowdData(state))
    this.setData(patch)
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
      m.progress=check ? (check.action==='arrived'?'已到达':'已出发'):'未出发'
    })
    const arrived=meal.members.filter(m=>m.progress==='已到达').length
    // 置顶座位是本局当前信息，重入时不必回看旧群聊。
    const source=meal.pin && meal.sign && (state.chat[meal.id]||[]).find(m=>m.id===meal.pin.messageId)
    const pinned=source ? {...source,clock:time.clock(source.time)} : null
    return { meal, chats, selectedWindow, checked: checked ? checked.action : '', arrived,pinned:pinned||null }
  },
  createData(state) {
    const hall = state.halls.find(h => h.id === this.data.form.hallId)
    const choices = state.windows.filter(w => w.hallId === this.data.form.hallId).map(w => view.windowView(state, w))
    return { formHall: hall, formWindows: choices, formWindow: choices.find(w => w.id === this.data.form.windowId), today: time.isoDate(Date.now()) }
  },
  personalMeals(state) {
    if (!state.profile) return { activeMeals: [], history: [], creditEntries: [] }
    const meals = state.meals.map(m => view.mealView(state, m)).filter(m => this.data.historyTab === 'hosting' ? m.hosting : (m.joined || m.left) && !m.hosting)
    const current = m => !m.left && ['open', 'full', 'running'].includes(m.status)
    const creditEntries = state.meals.filter(m => m.exits.some(exit => exit.userId === state.profile.id)).map(m => {
      const exit = m.exits.find(x => x.userId === state.profile.id)
      return { id: m.id, title: m.name, when: time.slotTime(exit.at, true), text: exit.late ? '临近开饭退出' : '提前退出', tag: '已记录' }
    })
    return { activeMeals: meals.filter(current), history: meals.filter(m => !current(m)), creditEntries }
  },
  dishData(state) {
    const screen = this.data.screen
    if (screen === 'my-reviews') {
      const mine = state.profile ? state.reviews.filter(r => r.userId === state.profile.id) : []
      return { reviews: mine.map(r => ({ ...view.reviewView(r), dishName: state.dishes.find(d => d.id === r.dishId).name })) }
    }
    if (screen === 'dish' || screen === 'review') {
      const item = state.dishes.find(d => d.id === this.params.id)
      const dish = item ? view.dishView(state, item) : null
      const entries = dish ? state.reviews.filter(r => r.dishId === dish.id).slice() : []
      entries.sort((a, b) => this.data.sortReview === 'rating' ? b.stars - a.stars || b.createdAt - a.createdAt : b.createdAt - a.createdAt)
      return { dish, reviews: entries.map(view.reviewView) }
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
  crowdData(state) {
    const hallId = this.data.screen === 'crowd' ? this.data.crowdHall : this.data.crowdForm.hallId
    const currentHall = state.halls.find(h => h.id === hallId) || state.halls[0]
    const allWindows = state.windows.filter(w => w.hallId === currentHall.id).map(w => view.windowView(state, w))
    const floors = [...new Set(allWindows.map(w => w.floor))]
    const reports = allWindows.filter(w => this.data.crowdFloor === 'all' || w.floor === this.data.crowdFloor).map(w => {
      const saved = state.crowd.find(r => r.windowId === w.id)
      const level = saved ? view.levels.find(l => l.id === saved.level) : null
      const minute = saved ? Math.max(0, Math.floor((Date.now() - saved.time) / 60000)) : 0
      const age = minute ? `${minute} 分钟前` : '刚刚'
      return { ...w, level, info: saved ? `${level.summary} · ${saved.author} ${age}上报` : '等待同学上报', reportTime: saved && saved.time }
    })
    const lowest = reports.find(r => r.level && r.level.id === 'low') || reports.find(r => r.level)
    const latest = Math.max(0, ...reports.map(r => r.reportTime || 0))
    return { currentHall, floors, reports, lowest, crowdTime: latest ? time.clock(latest) + ' 更新' : '暂无上报', reportWindows: allWindows, reportWindow: allWindows.find(w => w.id === this.data.crowdForm.windowId) }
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
  onInput(e) { this.setData({ [e.currentTarget.dataset.key]: e.detail.value }) },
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
    const w = this.data.windows.find(i => i.hallId === hallId)
    this.setData({ 'form.hallId': hallId, 'form.point':null, 'form.spot':'', 'form.windowId': w ? w.id : '' })
    this.refresh()
  },
  chooseFormWindow(e) {
    const window = this.data.formWindows[Number(e.detail.value)]
    if (window) { this.setData({ 'form.windowId': window.id }); this.refresh() }
  },
  publish() {
    const form = this.data.form
    const startsAt = time.fromInput(form.date, form.time)
    this.safe(() => store.createMeal({ ...form, startsAt }), meal => this.start('detail', { id: meal.id, published: 1 }, true))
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
    this.start('review', { id: selected, meal })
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
    this.submitting = true
    try {
      const photos = await Promise.all(this.data.reviewForm.photos.map(path => new Promise(resolve => {
        if (path.includes('/usr/') || !wx.getFileSystemManager) { resolve(path); return }
        wx.getFileSystemManager().saveFile({ tempFilePath: path, success: r => resolve(r.savedFilePath), fail: () => resolve(path) })
      })))
      if (!this._alive) return
      const dishId = store.addReview({ ...this.data.reviewForm, photos, dishId: this.params.id, mealId: this.params.meal })
      const previous = getCurrentPages().slice(-2, -1)[0]
      if (previous && previous.data.screen === 'dish' && previous.params.id === dishId) {
        previous.setData({ posted: true }); wx.navigateBack()
      } else this.start('dish', { id: dishId, posted: 1 }, true)
      view.toast('评价已发布')
    } catch (e) { view.error(e) } finally { this.submitting = false }
  },
  notice(e) {
    const state = store.read(), item = state.notifications.find(n => n.id === e.currentTarget.dataset.id)
    if (!item) return
    store.markRead(item.id)
    this.start(readEvents[item.kind] || 'detail', { id: item.mealId, from: 'mine' })
  },
  saveReminder() {
    if (this.data.rememberSaved) return
    this.safe(() => store.setReminder(this.params.id, this.data.remindChoice), () => this.setData({ rememberSaved: true }))
  },
  returnToMeal() {
    const previous = getCurrentPages().slice(-2, -1)[0]
    if (previous && previous.data.screen === 'detail' && previous.params.id === this.params.id) wx.navigateBack()
    else this.start('detail', { id: this.params.id, from: 'mine' }, true)
  },
  chooseCrowdHall(e) {
    const hallId = e.currentTarget.dataset.id
    this.setData({ crowdHall: hallId, crowdFloor: 'all', sheet: '' }); this.refresh()
  },
  chooseCrowdFloor(e) { this.setData({ crowdFloor: e.currentTarget.dataset.id, sheet: '' }); this.refresh() },
  chooseReportHall(e) {
    const hall = this.data.halls[Number(e.detail.value)]
    const window = this.data.windows.find(w => w.hallId === hall.id)
    this.setData({ 'crowdForm.hallId': hall.id, 'crowdForm.windowId': window ? window.id : '' }); this.refresh()
  },
  chooseReportWindow(e) {
    const candidate = this.data.reportWindows[Number(e.detail.value)]
    if (candidate) { this.setData({ 'crowdForm.windowId': candidate.id }); this.refresh() }
  },
  submitCrowd() {
    const form = this.data.crowdForm
    this.safe(() => store.reportCrowd(form.windowId, form.level), () => {
      const previous = getCurrentPages().slice(-2, -1)[0]
      if (previous && previous.data.screen === 'crowd') { previous.setData({ crowdHall: form.hallId }); wx.navigateBack() }
      else this.start('crowd', { hall: form.hallId }, true)
      view.toast('上报成功')
    })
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
    this.safe(() => store.certify(this.data.documentKind), () => {
      this.setData({ documentPhoto: '' }); this.refresh()
    })
  }
})
