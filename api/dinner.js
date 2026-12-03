const config = require('../config/index')
const store = require('../mock/store')
const http = require('./request')
const chen = require('../utils/chen/api')
const { fromApi } = require('../utils/remote-party')
const TASTES = { '辣': 'SPICY', '清淡': 'LIGHT', '不吃辣': 'LIGHT', '素食': 'VEGETARIAN', '清真': 'HALAL' }
const TIMES = { today_lunch: 'TODAY_LUNCH', today_dinner: 'TODAY_DINNER', tomorrow: 'TOMORROW' }
async function joinedIds() {
  const ids = new Set()
  let page = 1, more = true
  while (more) {
    const result = await http({ url: '/api/me/parties/joined', data: { page, pageSize: 50, includeHistory: false } })
    result.list.forEach(row => ids.add(row.partyId)); more = result.hasMore; page++
  }
  return ids
}
async function getDinners(params = {}) {
  if (config.useMock) return store.list(params)
  const session = await chen.getSession()
  const currentJoined = await joinedIds()
  const query = { page: params.page || 1, pageSize: params.pageSize || config.pageSize, timeFilter: TIMES[params.time], canteenId: params.canteen, tasteTags: TASTES[params.taste] ? [TASTES[params.taste]] : undefined, onlyRecruiting: Boolean(params.onlyOpen) }
  if (params.keyword) {
    // Search is a client feature; the frozen API has no keyword parameter.
    // Fetch all API pages before filtering so the displayed total is accurate.
    let page = 1, more = true, rows = []
    while (more) {
      const result = await http({ url: '/api/parties', data: Object.assign({}, query, { page, pageSize: 50 }) })
      rows = rows.concat(result.list); more = result.hasMore; page++
    }
    const keyword = params.keyword.toLowerCase()
    const items = rows.map(row => fromApi(row, session, currentJoined)).filter(row => [row.canteenName, row.window, (store.users[row.hostId] || {}).name, row.tastes.join(' ')].join(' ').toLowerCase().indexOf(keyword) >= 0)
    return { items, total: items.length, now: new Date(), serverPaged: false }
  }
  const result = await http({ url: '/api/parties', data: query })
  return { items: result.list.map(row => fromApi(row, session, currentJoined)), total: result.total, now: new Date(), serverPaged: true, hasMore: result.hasMore, page: result.page }
}
async function getDinner(id) {
  if (config.useMock) return store.get(id)
  const session = await chen.getSession()
  const row = await http({ url: '/api/parties/' + encodeURIComponent(id) })
  return { dinner: fromApi(row, session), now: new Date() }
}
async function joinDinner(id) {
  if (config.useMock) return store.join(id)
  return http({ url: '/api/parties/' + encodeURIComponent(id) + '/members', method: 'POST', data: {} })
}
async function leaveDinner(id) { if (config.useMock) return store.leave(id); return chen.exitParty(id) }
async function getMine() { if (config.useMock) return store.mine(); return chen.listMyParties({ tab: 'joined' }) }
module.exports = { getDinners, getDinner, joinDinner, leaveDinner, getMine }
