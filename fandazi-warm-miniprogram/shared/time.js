const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const pad = value => String(value).padStart(2, '0')

function clock(timestamp) {
  const date = new Date(timestamp)
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isoDate(timestamp) {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function at(day, hour, minute) {
  const date = new Date()
  date.setDate(date.getDate() + day)
  date.setHours(hour, minute, 0, 0)
  return date.getTime()
}

function nextDay(weekday, hour, minute) {
  const today = new Date().getDay()
  const offset = (weekday - today + 7) % 7
  const candidate = at(offset, hour, minute)
  return candidate > Date.now() ? candidate : at(offset + 7, hour, minute)
}

function fromInput(date, time) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return NaN
  const [year, month, day] = date.split('-').map(Number)
  const [hours, minutes] = time.split(':').map(Number)
  const value = new Date(year, month - 1, day, hours, minutes).getTime()
  return isoDate(value) === date && clock(value) === time ? value : NaN
}

function slotTime(timestamp, full = false) {
  const date = new Date(timestamp)
  const day = `${date.getMonth() + 1}月${date.getDate()}日`
  return `${full ? day + ' ' : ''}${weekdays[date.getDay()]} ${clock(timestamp)}`
}

module.exports = { clock, isoDate, at, nextDay, fromInput, slotTime }
