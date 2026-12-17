const store = require('../../shared/store')
const view = require('../../shared/view')
const foodTimes = [{ id: 'all', name: '不限' }, { id: 'lunch', name: '午餐' }, { id: 'dinner', name: '晚餐' }]
const orders = [{ id: 'soon', name: '用餐时间从早到晚', short: '按时间排序' }, { id: 'newest', name: '最新发布优先', short: '最新发布优先' }, { id: 'seats', name: '剩余席位最多优先', short: '剩余席位优先' }]
const defaults = () => ({ period: 'all', hall: 'all', openOnly: false })

Page({
  data: { meals: [], filter: defaults(), draft: defaults(), status: '', activeSort: 'soon', sortText: orders[0].short, halls: [], foodTimes, orders, sheet: '' },
  async onShow() {
    if(!store.loggedIn()) return view.flow('login',{},true)
    try { await store.sync() } catch(e) { view.error(e); return }
     this.load() },
  async refreshList() { try { await store.sync(); this.load(); view.toast('饭局列表已刷新') } catch(e) { view.error(e) } },
  load() {
    const state = store.read()
    const filter = this.data.filter
    const order = this.data.activeSort
    const meals = state.meals.filter(m=>m.listed).map(m => view.mealView(state, m)).filter(item => {
      const hour = new Date(item.startsAt).getHours()
      return item.status !== 'ended' && (filter.hall === 'all' || item.hallId === filter.hall) && (!filter.openOnly || item.status === 'open') &&
        (filter.period === 'all' || (filter.period === 'lunch' ? hour < 15 : hour >= 15))
    })
    meals.sort((a, b) => {
      if (order === 'newest') return b.createdAt - a.createdAt
      if (order === 'seats') {
        const seats = item => item.status === 'open' ? item.capacity - item.memberCount : -1
        const first = seats(b) - seats(a)
        if (first) return first
      }
      return a.startsAt - b.startsAt
    })
    const active = filter.hall !== 'all' || filter.period !== 'all' || filter.openOnly
    this.setData({ meals, status: active ? '已筛选' : '全部饭局', halls: [{ id: 'all', name: '全部' }, ...state.halls], sortText: orders.find(x => x.id === order).short })
  },
  openMeal(e) { view.flow('detail', { id: e.currentTarget.dataset.id }) },
  create() { view.flow('create') },
  openFilter() { this.setData({ sheet: 'filter', draft: { ...this.data.filter } }) },
  openSort() { this.setData({ sheet: 'sort', sortDraft: this.data.activeSort }) },
  closeSheet() { this.setData({ sheet: '' }) },
  noop() {},
  chooseFilter(e) {
    const { field, value } = e.currentTarget.dataset
    this.setData({ ['draft.' + field]: value })
  },
  switchOpen(e) { this.setData({ 'draft.openOnly': e.detail.value }) },
  reset() { this.setData({ draft: defaults() }) },
  commitFilter() {
    this.setData({ filter: this.data.draft, sheet: '' })
    this.load()
  },
  chooseSort(e) { this.setData({ sortDraft: e.currentTarget.dataset.id }) },
  commitSort() {
    this.setData({ activeSort: this.data.sortDraft, sheet: '' })
    this.load()
  }
})
