const store = require('./mock/store')
App({
  onLaunch() { store.init() },
  globalData: { me: store.me, schemaVersion: 'v2.1.1', preview: true }
})
