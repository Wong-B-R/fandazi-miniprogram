// Translate API data into the existing square/detail view model only.
const { users } = require('../mock/data')
const LABELS = { SPICY: '辣', LIGHT: '清淡', VEGETARIAN: '素食', HALAL: '清真' }
const PAYMENTS = { AA: 'AA', SEPARATE: '各付各的', OWNER_PAY: '发起人先付', HOST_PAY: '发起人先付' }
function fromApi(party, session, joinedIds) {
  const current = String(session.userId)
  const idForView = id => String(id) === current ? 'me' : String(id)
  const owner = party.owner || {}
  const ownerId = party.ownerId || owner.userId
  const people = [owner].concat(party.members || [])
  people.forEach(person => {
    const id = person.userId || person.id
    if (!id) return
    const key = idForView(id)
    users[key] = { id: key, name: person.nickname || person.name || '同学', avatar: person.avatarUrl || '/assets/avatars/a2.png', taste: (person.tasteTags || []).map(x => LABELS[x] || x).join(' · ') }
  })
  const memberIds = (party.members || []).map(person => idForView(person.userId || person.id))
  const isOwner = String(ownerId) === current
  return {
    id: party.partyId || party.id,
    title: '一起吃饭，从这里开始', hostId: idForView(ownerId),
    canteenId: party.canteenId || '', canteenName: party.canteenName,
    window: party.stallName || '', capacity: party.capacity,
    memberCount: party.memberCount, memberIds,
    isJoined: isOwner || memberIds.indexOf('me') >= 0 || Boolean(joinedIds && joinedIds.has(party.partyId || party.id)),
    payment: PAYMENTS[party.paymentMethod] || '',
    tastes: (owner.tasteTags || []).map(x => LABELS[x] || x),
    note: party.remark || '', startAt: new Date(party.mealTime),
    cancelled: party.status === 'CANCELLED', finished: party.status === 'FINISHED'
  }
}
module.exports = { fromApi, LABELS }
