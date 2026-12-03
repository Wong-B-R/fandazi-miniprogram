const config = require('../../config/index')
const store = require('../../mock/store')
const { getDinners } = require('../../api/dinner')
const { toCardVM } = require('../../utils/view')

const TIME_LABEL = {
  '': '时间',
  today_lunch: '今天午饭',
  today_dinner: '今天晚饭',
  tomorrow: '明天'
}

Page({
  data: {
    loading: true,
    error: false,
    keyword: '',
    filters: { time: '', canteen: '', taste: '', onlyOpen: false },
    labels: { time: '时间', canteen: '全部食堂', taste: '口味不限' },
    activeCount: 0,
    filterVisible: false,
    skeletons: [1, 2],
    canteens: store.canteens,
    tastes: store.tastes,
    allItems: [],
    items: [],
    total: 0,
    page: 1,
    hasMore: false,
    toast: { visible: false, text: '' }
  },

  onLoad: function () {
    const that = this
    this.fetch(true).then(function () {
      that._loaded = true
    })
  },

  onShow: function () {
    if (this._loaded) this.fetch(false, true)
  },

  fetch: function (reset, silent) {
    const that = this
    const filters = this.data.filters
    const requestId = this._requestId = (this._requestId || 0) + 1
    if (!silent) this.setData({ loading: true, error: false })
    const nextPage = reset ? 1 : (this.data.page || 1)
    return Promise.all([getDinners({
      time: filters.time,
      canteen: filters.canteen,
      taste: filters.taste,
      onlyOpen: filters.onlyOpen,
      keyword: this.data.keyword,
      page: nextPage,
      pageSize: config.pageSize
    }), config.useMock ? Promise.resolve(store.canteens) : require('../../utils/chen/api').getCanteens()]).then(function (values) {
      const res = values[0]
      if (requestId !== that._requestId) return
      that.setData({ canteens: values[1] })
      const now = res.now
      const all = res.items.map(function (d) { return toCardVM(d, now) })
      const page = reset ? 1 : that.data.page
      const items = res.serverPaged ? (reset ? all : that.data.items.concat(all)) : all.slice(0, page * config.pageSize)
      that.setData({
        allItems: all,
        items: items,
        total: res.total,
        page: page,
        hasMore: res.serverPaged ? res.hasMore : items.length < all.length,
        serverPaged: Boolean(res.serverPaged),
        loading: false,
        error: false
      })
    }).catch(function () {
      if (requestId !== that._requestId) return
      that.setData({ loading: false, error: true })
    })
  },

  computeLabels: function (filters) {
    let canteenName = '全部食堂'
    for (let i = 0; i < this.data.canteens.length; i++) {
      if (this.data.canteens[i].id === filters.canteen) canteenName = this.data.canteens[i].name
    }
    return {
      time: TIME_LABEL[filters.time] || '时间',
      canteen: canteenName,
      taste: filters.taste || '口味不限'
    }
  },

  computeActive: function (f) {
    let n = 0
    if (f.time) n++
    if (f.canteen) n++
    if (f.taste) n++
    if (f.onlyOpen) n++
    return n
  },

  onOpenFilter: function () {
    this.setData({ filterVisible: true })
  },

  onFilterClose: function () {
    this.setData({ filterVisible: false })
  },

  onFilterApply: function (e) {
    const filters = e.detail.value
    this.setData({
      filters: filters,
      labels: this.computeLabels(filters),
      activeCount: this.computeActive(filters),
      filterVisible: false
    })
    this.fetch(true)
  },

  onClearOnlyOpen: function () {
    const filters = Object.assign({}, this.data.filters, { onlyOpen: false })
    this.setData({
      filters: filters,
      labels: this.computeLabels(filters),
      activeCount: this.computeActive(filters)
    })
    this.fetch(true)
  },

  onSearch: function (e) {
    const value = e.detail.value
    const that = this
    this.setData({ keyword: value })
    if (this._searchTimer) clearTimeout(this._searchTimer)
    this._searchTimer = setTimeout(function () {
      that.fetch(true)
    }, 260)
  },

  onReset: function () {
    const filters = { time: '', canteen: '', taste: '', onlyOpen: false }
    this.setData({
      keyword: '',
      filters: filters,
      labels: this.computeLabels(filters),
      activeCount: 0
    })
    this.fetch(true)
  },

  onRetry: function () {
    this.fetch(true)
  },

  onLoadMore: function () {
    if (!this.data.hasMore) return
    const page = this.data.page + 1
    if (this.data.serverPaged) { this.setData({ page }); return this.fetch(false) }
    this.setData({
      page: page,
      items: this.data.allItems.slice(0, page * config.pageSize),
      hasMore: page * config.pageSize < this.data.allItems.length
    })
  },

  onCardTap: function (e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.detail.id })
  },

  onCreate: function () {
    wx.switchTab({ url: '/pages/create/create' })
  },

  onTabChange: function (e) {
    if (e.detail.tab === 'mine') {
      wx.switchTab({ url: '/pages/my/my' })
    }
  },

  onPullDownRefresh: function () {
    const that = this
    this.fetch(true).then(function () {
      wx.stopPullDownRefresh()
    }).catch(function () {
      wx.stopPullDownRefresh()
    })
  },

  showToast: function (text) {
    const that = this
    this.setData({ toast: { visible: true, text: text } })
    if (this._toastTimer) clearTimeout(this._toastTimer)
    this._toastTimer = setTimeout(function () {
      that.setData({ toast: { visible: false, text: '' } })
    }, 2200)
  },

  onShareAppMessage: function () {
    return {
      title: '饭搭子 · 今天和谁一起吃？',
      path: '/pages/list/list'
    }
  }
})
