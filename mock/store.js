// 合并适配层：保留穆巴来克页面接口，所有数据统一读写陈国鋆本地适配器。
const { mockStore } = require('../utils/chen/store')
const { users, canteens, tastes } = require('./data')
const { diffDays, isSameDay, isLunch, isDinner } = require('../utils/date')
const { derive, STATUS } = require('../utils/status')
const canteenIds = { '1': 'lishan', '2': 'shiyan', '3': 'xinyuan' }
const paymentNames = { AA: 'AA', SEPARATE: '各付各的', HOST_PAY: '发起人先付' }
function init() {}
function now() { return new Date() }
function remember(m) {
  if (!m || !m.id) return
  users[m.id] = Object.assign({}, users[m.id] || {}, {
    id: m.id, name: m.name || m.nickname || '同学', avatar: m.avatar || '/assets/avatars/a2.png', taste: m.taste || '清淡'
  })
}
function fromParty(p) {
  ;(p.members || []).forEach(remember)
  remember(Object.assign({}, p.host || {}, { id: p.creatorId, name: p.hostName }))
  return {
    id: p.id, title: p.title || '一起吃饭，从这里开始', hostId: p.creatorId,
    canteenId: canteenIds[p.canteenId] || p.canteenId, canteenName: p.canteenName, window: p.stallName || '',
    capacity: p.capacity, memberIds: p.memberIds.slice(), payment: paymentNames[p.paymentMethod] || p.paymentMethod,
    tastes: p.tastes || [], note: p.remark || '', startAt: new Date(p.mealTime), cancelled: p.status === 'CANCELLED'
  }
}
function matchTime(d, filter, n) {
  if (!filter) return true
  if (filter === 'today_lunch') return isSameDay(d.startAt, n) && isLunch(d.startAt)
  if (filter === 'today_dinner') return isSameDay(d.startAt, n) && isDinner(d.startAt)
  if (filter === 'tomorrow') return diffDays(d.startAt, n) === 1
  return true
}
async function list(params) {
  const p = params || {}, n = now()
  const all = (await mockStore.listAll()).map(fromParty)
  const items = all.filter(function (d) {
    const status = derive(d, n)
    if (!matchTime(d, p.time, n)) return false
    if (p.canteen && d.canteenId !== p.canteen) return false
    if (p.taste && d.tastes.indexOf(p.taste) === -1) return false
    if (p.onlyOpen && status !== STATUS.OPEN && status !== STATUS.ALMOST_FULL) return false
    const host = users[d.hostId] || {}
    const hay = [d.canteenName, d.window, host.name, d.tastes.join(' '), d.payment].join(' ')
    return !p.keyword || hay.indexOf(p.keyword) !== -1
  })
  const rank = { OPEN: 0, ALMOST_FULL: 0, FULL: 1, CANCELLED: 2, ENDED: 3 }
  items.sort(function (a,b) { return rank[derive(a,n)] - rank[derive(b,n)] || a.startAt - b.startAt })
  return { items: items, total: items.length, now: n }
}
async function get(id) { return { dinner: fromParty(await mockStore.getParty(id)), now: now() } }
async function join(id) { return { dinner: fromParty(await mockStore.joinParty(id)), now: now() } }
async function leave(id) { const result = await mockStore.exitParty(id); return { dinner: fromParty(result.party), now: now() } }
async function mine() { const result = await mockStore.listMyParties({ tab: 'joined', pageSize: 1000 }); return { items: result.list.map(fromParty), now: now() } }
module.exports = { init, now, list, get, join, leave, mine, reset: mockStore.reset, canteens, tastes, users, me: users.me }
