const { getDinner, joinDinner } = require('../../api/dinner')
const { toDetailVM } = require('../../utils/view')

const ERROR_TEXT = {
  FULL: '手慢一步，饭局已满',
  CANCELLED: '饭局已被发起人取消',
  ALREADY_JOINED: '你已经在局里了',
  STARTED: '饭局已开始，无法加入',
  NETWORK: '网络开小差了，请重试'
}

Page({
  data: {
    id: '',
    loading: true,
    error: false,
    vm: null,
    joinVisible: false,
    joining: false,
    lastSeat: false,
    toast: { visible: false, text: '' }
  },

  onLoad: function (query) {
    const id = (query && query.id) || 'FD1120'
    this.setData({ id: id })
    this.fetch(true)
  },

  onShow: function () {
    if (this._loaded) this.fetch(false)
  },

  fetch: function (showLoading) {
    const that = this
    if (showLoading) this.setData({ loading: true, error: false })
    return getDinner(this.data.id).then(function (res) {
      const vm = toDetailVM(res.dinner, res.now)
      that.setData({
        vm: vm,
        loading: false,
        error: false,
        lastSeat: vm.count === vm.capacity - 1
      })
      that._loaded = true
    }).catch(function () {
      that.setData({ loading: false, error: true })
    })
  },

  onPrimary: function () {
    const vm = this.data.vm
    if (!vm) return
    if (vm.ctaType === 'join') {
      this.setData({ joinVisible: true })
      return
    }
    if (vm.ctaType === 'manage') {
      wx.switchTab({ url: '/pages/my/my' })
      return
    }
    this.showToast(vm.banner || '当前不可加入')
  },

  onSecondary: function () {
    const vm = this.data.vm
    if (!vm) return
    if (vm.secondaryType === 'back') {
      wx.navigateBack({
        fail: function () {
          wx.reLaunch({ url: '/pages/list/list' })
        }
      })
    }
  },

  onCancelJoin: function () {
    this.setData({ joinVisible: false })
  },

  onConfirmJoin: function () {
    const that = this
    if (this.data.joining) return
    this.setData({ joining: true })
    joinDinner(this.data.id).then(function () {
      that.setData({ joining: false, joinVisible: false })
      that.showToast('加入成功，已为你保留席位')
      return that.fetch(false)
    }).catch(function (err) {
      that.setData({ joining: false, joinVisible: false })
      that.showToast(ERROR_TEXT[err.code] || err.message || '加入失败，请重试')
      that.fetch(false)
    })
  },

  onBackList: function () {
    wx.reLaunch({ url: '/pages/list/list' })
  },

  onShareAppMessage: function () {
    const vm = this.data.vm
    if (!vm) {
      return { title: '饭搭子 · 一起吃饭，刚刚好', path: '/pages/list/list' }
    }
    return {
      title: vm.host.name + '邀请你加入「' + vm.place + '」饭局',
      path: '/pages/detail/detail?id=' + vm.id
    }
  },

  showToast: function (text) {
    const that = this
    this.setData({ toast: { visible: true, text: text } })
    if (this._toastTimer) clearTimeout(this._toastTimer)
    this._toastTimer = setTimeout(function () {
      that.setData({ toast: { visible: false, text: '' } })
    }, 2400)
  }
})
