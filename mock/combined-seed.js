// 将穆巴来克原有场景映射到陈国鋆的数据模型，供所有页面共同使用。
const { buildDinners, users } = require('./data')
const canteenIds = { lishan: '1', shiyan: '2', xinyuan: '3' }
function member(id) {
  const u = users[id] || { name: '同学' }
  return { id: id === 'me' ? 'me' : 'mu_' + id, name: u.name, avatar: u.avatar, taste: u.taste }
}
function buildMubarakParties() {
  const now = new Date()
  return buildDinners().map(function (d) {
    const members = d.memberIds.map(member)
    const host = member(d.hostId)
    const joined = d.memberIds.indexOf('me') !== -1
    return {
      id: d.id, title: d.title, mealTime: d.startAt.toISOString(),
      canteenId: canteenIds[d.canteenId], canteenName: d.canteenName, stallName: d.window,
      capacity: d.capacity, memberCount: members.length,
      paymentMethod: d.payment === '各付各的' ? 'SEPARATE' : 'AA', remark: d.note,
      status: d.cancelled ? 'CANCELLED' : d.startAt <= now ? 'FINISHED' : members.length >= d.capacity ? 'FULL' : 'RECRUITING',
      creatorId: host.id, hostName: host.name, memberIds: members.map(function (m) { return m.id }), members: members,
      membershipStatus: joined ? 'JOINED' : '', joinedAt: joined ? new Date(now.getTime() - 86400000).toISOString() : null,
      leftAt: null, createdAt: new Date(now.getTime() - 172800000).toISOString(),
      isHost: false, tastes: d.tastes, host: host
    }
  })
}
module.exports = { buildMubarakParties }
