const store = require('../../mock/store')
const { getMine } = require('../../api/dinner')
const { toCardVM } = require('../../utils/view')
const { derive, STATUS } = require('../../utils/status')

Page({
  data: {
    loading: true,
    tab: 'joined',
    current: [],
    history: [],
    toast: { visible: false, text: '' }
  },

  onLoad: function () {
    this.fetch()
  },

  onShow: function () {
    if (this._loaded) this.fetch()
  },

  fetch: function () {
    const that = this
    this.setData({ loading: true })
    getMine().then(function (res) {
      const current = []
      const history = []
      res.items.forEach(function (d) {
        const vm = toCardVM(d, res.now)
        vm.status = derive(d, res.now)
        if (vm.status === STATUS.ENDED || vm.status === STATUS.CANCELLED) {
          history.push(vm)
        } else {
          current.push(vm)
        }
      })
      that.setData({ current: current, history: history, loading: false })
      that._loaded = true
    }).catch(function () {
      that.setData({ loading: false })
    })
  },

  onTab: function (e) {
    this.setData({ tab: e.currentTarget.dataset.tab })
  },

  onCardTap: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.detail.id })
  },

  onGoList: function () {
    wx.reLaunch({ url: '/pages/list/list' })
  },

  onTabChange: function (e) {
    if (e.detail.tab === 'list') {
      wx.reLaunch({ url: '/pages/list/list' })
    }
  },

  onResetDemo: function () {
    const that = this
    wx.showModal({
      title: '重置演示数据',
      content: '会清掉本地加入记录，恢复到初始 mock 状态。',
      confirmText: '重置',
      success: function (res) {
        if (!res.confirm) return
        store.reset()
        that.fetch()
        that.showToast('已重置演示数据')
      }
    })
  },

  showToast: function (text) {
    const that = this
    this.setData({ toast: { visible: true, text: text } })
    if (this._toastTimer) clearTimeout(this._toastTimer)
    this._toastTimer = setTimeout(function () {
      that.setData({ toast: { visible: false, text: '' } })
    }, 2200)
  }
})
