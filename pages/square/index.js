// ========== 引入依赖 ==========
const config = require('../../config.js')
const store = require('../../shared/store')
const view = require('../../shared/view')
const api = require('../../shared/api')

// ========== 通用请求封装，自动携带鉴权 ==========
function request(options) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: config.baseUrl + options.url,
      method: options.method || 'GET',
      header: {
        'Authorization': 'Bearer ' + config.testToken,
        'content-type': 'application/json'
      },
      data: options.data || {},
      success: res => {
        if (res.statusCode === 200 && res.data.code === 'OK') {
          resolve(res.data.data)
        } else if (res.statusCode === 401) {
          wx.showToast({ title: '请先登录', icon: 'none' })
          reject(res.data)
        } else {
          wx.showToast({ title: res.data.message || '请求失败', icon: 'none' })
          reject(res.data)
        }
      },
      fail: err => {
        wx.showToast({ title: '网络连接失败', icon: 'none' })
        reject(err)
      }
    })
  })
}

// ========== 常量配置 ==========
const foodTimes = [{ id: 'all', name: '不限' }, { id: 'lunch', name: '午餐' }, { id: 'dinner', name: '晚餐' }]
const orders = [{ id: 'soon', name: '用餐时间从早到晚', short: '按时间排序' }, { id: 'newest', name: '最新发布优先', short: '最新发布优先' }, { id: 'seats', name: '剩余席位最多优先', short: '剩余席位优先' }]
const defaults = () => ({ period: 'all', hall: 'all', openOnly: false })

Page({
  data: {
    meals: [],
    filter: defaults(),
    draft: defaults(),
    status: '',
    activeSort: 'soon',
    sortText: orders[0].short,
    halls: [],
    foodTimes,
    orders,
    sheet: '',
    page: 1,
    pageSize: 10,
    total: 0
  },

  onShow() {
    api.syncIdentity(() => api.syncCatalog(() => this.load()))
  },

  refreshList() {
    this.load()
    view.toast('饭局列表已刷新')
  },

  // ========== 核心：本地饭局 + 后端饭局合并展示 ==========
  load() {
    const filter = this.data.filter
    const order = this.data.activeSort

    // 1. 先渲染本地已有数据（包括之前的演示饭局）
    this.render()

    // 2. 再拉后端饭局列表，同步进本地 store 后重新渲染
    const params = {
      page: this.data.page,
      pageSize: this.data.pageSize,
      sort: order
    }
    if (filter.openOnly) params.onlyRecruiting = true
    if (filter.period !== 'all') params.timeFilter = filter.period
    if (filter.hall !== 'all') params.canteenId = api.canteenBackendId(filter.hall)

    wx.request({
      url: config.baseUrl + '/api/parties',
      method: 'GET',
      header: { 'Authorization': 'Bearer ' + config.testToken },
      data: params,
      success: res => {
        if (res.statusCode === 200 && res.data && res.data.code === 'OK') {
          const page = res.data.data || {}
          api.importOverview(page.list || [])
          this.render()
        }
      },
      fail: () => {
        console.error('加载饭局列表失败，仅显示本地数据')
      }
    })
  },

// 用本地 store 统一渲染（本地数据 + 后端同步进来的数据）
  render() {
    const state = store.read()
    const filter = this.data.filter
    const order = this.data.activeSort

    let list = state.meals.map(m => view.mealView(state, m))

    if (filter.hall !== 'all') list = list.filter(m => m.hallId === filter.hall)
    if (filter.period !== 'all') {
      list = list.filter(m => {
        const hour = new Date(m.startsAt).getHours()
        return filter.period === 'lunch' ? hour < 15 : hour >= 15
      })
    }
    if (filter.openOnly) list = list.filter(m => m.status === 'open')

    if (order === 'soon') list.sort((a, b) => a.startsAt - b.startsAt)
    else if (order === 'newest') list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    else if (order === 'seats') list.sort((a, b) => (b.capacity - b.memberCount) - (a.capacity - a.memberCount))

    const active = filter.hall !== 'all' || filter.period !== 'all' || filter.openOnly
    this.setData({
      meals: list,
      total: list.length,
      status: active ? '已筛选' : '全部饭局',
      halls: [{ id: 'all', name: '全部' }, ...state.halls],
      sortText: orders.find(x => x.id === order).short
    })
  },

  openMeal(e) {
    view.flow('detail', { id: e.currentTarget.dataset.id })
  },

  create() {
    view.flow('create')
  },

  openFilter() {
    this.setData({ sheet: 'filter', draft: { ...this.data.filter } })
  },

  openSort() {
    this.setData({ sheet: 'sort', sortDraft: this.data.activeSort })
  },

  closeSheet() {
    this.setData({ sheet: '' })
  },

  noop() {},

  chooseFilter(e) {
    const { field, value } = e.currentTarget.dataset
    this.setData({ ['draft.' + field]: value })
  },

  switchOpen(e) {
    this.setData({ 'draft.openOnly': e.detail.value })
  },

  reset() {
    this.setData({ draft: defaults() })
  },

  commitFilter() {
    this.setData({ filter: this.data.draft, sheet: '' })
    this.load()
  },

  chooseSort(e) {
    this.setData({ sortDraft: e.currentTarget.dataset.id })
  },

  commitSort() {
    this.setData({ activeSort: this.data.sortDraft, sheet: '' })
    this.load()
  }
})
