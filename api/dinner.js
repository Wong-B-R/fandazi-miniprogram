const config = require('../config/index')
const store = require('../mock/store')
// 合并预览固定使用统一的本地适配器，避免误接两套不同接口。
function request() { return Promise.reject(new Error('合并预览暂不连接真实后端')) }

function getDinners(params) {
  if (config.useMock) return store.list(params)
  return request({ url: '/api/dinners', data: params })
}

function getDinner(id) {
  if (config.useMock) return store.get(id)
  return request({ url: '/api/dinners/' + id })
}

function joinDinner(id) {
  if (config.useMock) return store.join(id)
  return request({ url: '/api/dinners/' + id + '/join', method: 'POST' })
}

function leaveDinner(id) {
  if (config.useMock) return store.leave(id)
  return request({ url: '/api/dinners/' + id + '/leave', method: 'POST' })
}

function getMine() {
  if (config.useMock) return store.mine()
  return request({ url: '/api/dinners/mine', data: { tab: 'joined', scope: 'all' } })
}

module.exports = { getDinners, getDinner, joinDinner, leaveDinner, getMine }
