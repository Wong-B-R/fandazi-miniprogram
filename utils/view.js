const { users } = require('../mock/data')
const { derive, text, tone, STATUS } = require('./status')
const { cardTime, detailTime, detailSub, countdown } = require('./date')

function user(id) {
  return users[id] || { id, name: '同学', avatar: '/assets/avatars/a1.png', taste: '清淡' }
}

function toCardVM(d, now) {
  const status = derive(d, now)
  const count = Number.isInteger(d.memberCount) ? d.memberCount : d.memberIds.length
  const host = user(d.hostId)
  return {
    id: d.id,
    timeText: cardTime(d.startAt, now),
    status,
    statusText: text(status),
    tone: tone(status),
    place: d.canteenName + ' · ' + d.window,
    tags: (d.tastes || []).concat(d.payment ? [d.payment] : []).slice(0, 3),
    hostName: host.name,
    hostAvatar: host.avatar,
    count,
    capacity: d.capacity,
    countText: count + '/' + d.capacity + ' 人',
    seatsText: status === STATUS.FULL ? '已满员' : '还剩 ' + (d.capacity - count) + ' 席',
    full: status === STATUS.FULL,
    isJoined: (d.isJoined === true || d.memberIds.indexOf('me') > -1)
  }
}

function toDetailVM(d, now) {
  const status = derive(d, now)
  const count = Number.isInteger(d.memberCount) ? d.memberCount : d.memberIds.length
  const host = user(d.hostId)
  const members = d.memberIds
    .filter(function (id) { return id !== d.hostId })
    .map(function (id) {
      const u = user(id)
      return { id, name: u.name, avatar: u.avatar, role: '成员', taste: u.taste || '清淡' }
    })
  const isJoined = (d.isJoined === true || d.memberIds.indexOf('me') > -1)
  const emptySlots = []
  for (let i = 0; i < d.capacity - count; i++) emptySlots.push(i)

  let ctaType = 'join'
  let ctaText = '我要上桌'
  let secondaryText = '分享'
  let secondaryType = 'share'
  let banner = ''

  if (status === STATUS.CANCELLED) {
    ctaType = 'disabled'
    ctaText = '饭局已取消'
    secondaryText = ''
    secondaryType = ''
    banner = '发起人已取消，参加历史仍保留在我的饭局'
  } else if (status === STATUS.ENDED) {
    ctaType = 'disabled'
    ctaText = '饭局已结束'
    secondaryText = ''
    secondaryType = ''
    banner = '饭局已到约饭时间，不可再加入'
  } else if (isJoined) {
    ctaType = 'manage'
    ctaText = '查看我的饭局'
    secondaryText = ''
    secondaryType = ''
  } else if (status === STATUS.FULL) {
    ctaType = 'disabled'
    ctaText = '已满员'
    secondaryText = '返回广场'
    secondaryType = 'back'
    banner = '饭局已满，暂时无法加入'
  }

  return {
    id: d.id,
    title: d.title,
    timeText: detailTime(d.startAt),
    subText: detailSub(d.startAt, now),
    countdown: countdown(d.startAt, now),
    place: d.canteenName,
    window: d.window,
    payment: d.payment,
    note: d.note,
    status,
    statusText: text(status),
    tone: tone(status),
    count,
    capacity: d.capacity,
    countText: count + '/' + d.capacity + ' 人',
    isJoined,
    isHost: d.hostId === 'me',
    host: {
      id: host.id,
      name: host.name,
      avatar: host.avatar,
      credit: host.credit || '信用优秀，守时赴约',
      taste: host.taste || '清淡',
      verified: true
    },
    members,
    emptySlots,
    ctaType,
    ctaText,
    secondaryText,
    secondaryType,
    banner,
    rules: [
      '人数达到上限后停止报名',
      '距开饭至少 1 小时退出，不记录迟退',
      '不足 1 小时退出只记录迟退，第二周不扣分'
    ]
  }
}

module.exports = { toCardVM, toDetailVM, user }
