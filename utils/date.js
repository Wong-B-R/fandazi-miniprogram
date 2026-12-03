const config = require('../config/index')

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function demoNow() {
  const d = new Date()
  if (config.demoClock) d.setHours(config.demoClock.hour, config.demoClock.minute, 0, 0)
  return d
}

function at(dayOffset, hour, minute) {
  const d = demoNow()
  d.setDate(d.getDate() + dayOffset)
  d.setHours(hour, minute, 0, 0)
  return d
}

function startOfDay(d) {
  const x = new Date(d.getTime())
  x.setHours(0, 0, 0, 0)
  return x
}

function diffDays(d, now) {
  return Math.round((startOfDay(d) - startOfDay(now)) / 86400000)
}

function dayLabel(d, now) {
  const n = diffDays(d, now)
  if (n === 0) return '今天'
  if (n === 1) return '明天'
  if (n === -1) return '昨天'
  return (d.getMonth() + 1) + '月' + d.getDate() + '日'
}

function weekday(d) {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][d.getDay()]
}

function clock(d) {
  return pad(d.getHours()) + ':' + pad(d.getMinutes())
}

function meal(d) {
  return d.getHours() < 15 ? '午饭' : '晚饭'
}

function cardTime(d, now) {
  return dayLabel(d, now) + ' ' + clock(d)
}

function detailTime(d) {
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + clock(d)
}

function detailSub(d, now) {
  return weekday(d) + '，' + dayLabel(d, now) + meal(d)
}

function countdown(d, now) {
  const mins = Math.round((d.getTime() - now.getTime()) / 60000)
  if (mins <= 0) return '已到约饭时间'
  if (mins < 60) return '距开饭 ' + mins + ' 分钟'
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? '距开饭 ' + h + ' 小时 ' + m + ' 分钟' : '距开饭 ' + h + ' 小时'
}

function isSameDay(a, b) {
  return startOfDay(a).getTime() === startOfDay(b).getTime()
}

function isLunch(d) {
  return d.getHours() >= 10 && d.getHours() < 15
}

function isDinner(d) {
  return d.getHours() >= 16 && d.getHours() < 22
}

module.exports = {
  pad,
  demoNow,
  at,
  startOfDay,
  diffDays,
  dayLabel,
  weekday,
  clock,
  meal,
  cardTime,
  detailTime,
  detailSub,
  countdown,
  isSameDay,
  isLunch,
  isDinner
}
