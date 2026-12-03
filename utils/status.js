const STATUS = {
  OPEN: 'OPEN',
  ALMOST_FULL: 'ALMOST_FULL',
  FULL: 'FULL',
  CANCELLED: 'CANCELLED',
  ENDED: 'ENDED'
}

const LABEL = {
  OPEN: '报名中',
  ALMOST_FULL: '即将满员',
  FULL: '已满员',
  CANCELLED: '已取消',
  ENDED: '已结束'
}

const TONE = {
  OPEN: 'green',
  ALMOST_FULL: 'orange',
  FULL: 'grey',
  CANCELLED: 'red',
  ENDED: 'grey'
}

function derive(dinner, now) {
  if (dinner.cancelled) return STATUS.CANCELLED
  if (dinner.finished || now.getTime() >= dinner.startAt.getTime()) return STATUS.ENDED
  const count = Number.isInteger(dinner.memberCount) ? dinner.memberCount : dinner.memberIds.length
  if (count >= dinner.capacity) return STATUS.FULL
  if (count === dinner.capacity - 1) return STATUS.ALMOST_FULL
  return STATUS.OPEN
}

function text(status) {
  return LABEL[status] || ''
}

function tone(status) {
  return TONE[status] || 'grey'
}

function isJoinable(status) {
  return status === STATUS.OPEN || status === STATUS.ALMOST_FULL
}

function disabledReason(status) {
  if (status === STATUS.FULL) return '饭局已满，暂时无法加入'
  if (status === STATUS.CANCELLED) return '饭局已被发起人取消'
  if (status === STATUS.ENDED) return '饭局已结束'
  return ''
}

module.exports = { STATUS, derive, text, tone, isJoinable, disabledReason }
