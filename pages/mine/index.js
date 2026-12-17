const store = require('../../shared/store')
const view = require('../../shared/view')
const api = require('../../shared/api')

const entries = [
  { key: 'messages', icon: 'chat', title: '消息', copy: '群聊、饭局变动和开饭提醒' },
  { key: 'my-meals', icon: 'bowl', title: '我的饭局', copy: '查看我发起和参加的饭局' },
  { key: 'verification', icon: 'shield', title: '校园认证', copy: '查看学校及认证信息' },
  { key: 'my-reviews', icon: 'star', title: '我的评价', copy: '看看我给食堂菜品写过的评价' },
  { key: 'reminder', icon: 'bell', title: '提醒设置', copy: '管理开饭前的站内提醒' }
]

Page({
  data: { profile: null, rows: [], unread: 0, initials: '' },
  onShow() {
    this.render()
    // 先同步后端身份/认证状态，再拉一次站内通知（开饭提醒只弹本人一次）
    api.syncIdentity(() => this.render())
    api.syncNotifications(list => {
      this.render()
      this.popupOnce(list)
    })
  },
  render() {
    store.deliverReminders()
    const state = store.read()
    const profile = state.profile
    const verification = profile ? ({ approved: '已认证', unverified: '去认证', pending: '审核中', rejected: '已驳回' })[profile.campus.state] : ''
    this.setData({ profile, rows: entries.map(x => ({ ...x, tag: x.key === 'verification' ? verification : '' })), unread: view.unread(state), initials: profile ? profile.name[0] : '' })
  },
  popupOnce(list) {
    const n = (list || []).find(x => x.type === 'MEAL_REMINDER' && !x.popupHandled && !x.read)
    if (!n || this.shownPopupId === n.id) return
    this.shownPopupId = n.id
    wx.showModal({
      title: n.title || '开饭提醒',
      content: (n.body || '') + '，记得准时到集合点哦',
      showCancel: false,
      confirmText: '知道了',
      complete: () => {
        api.markPopupHandled(n.id)
        store.markRead(n.id)
        this.shownPopupId = ''
        this.render()
      }
    })
  },
  open(e) {
    const screen = e.currentTarget.dataset.screen
    if (screen === 'reminder') {
      const state = store.read()
      const meal = state.meals.find(m => store.member(m, state.profile) && ['open', 'full'].includes(store.status(m)))
      if (meal) view.flow('reminder', { id: meal.id })
      else view.toast('参加饭局后可以设置开饭提醒')
      return
    }
    view.flow(screen)
  },
  browse() { view.tab('square') },
  login() { view.flow('login') },
  switchAccount() {
    wx.showModal({ title: '切换账号', content: '将退出本机当前登录。', confirmText: '退出登录', confirmColor: '#9F351E', success: r => {
      if (!r.confirm) return
      store.signOut()
      this.onShow()
      view.flow('login')
    } })
  }
})
