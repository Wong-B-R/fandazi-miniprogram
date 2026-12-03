module.exports = {
  // The isolated backend started by scripts/local.py listens here.
  useMock: false,
  baseURL: 'http://127.0.0.1:18080',
  // Local developer-tools fixtures only. Ignored for any non-loopback server.
  // 1 = owner, 2 = member, 3 = another member; production uses wx.login.
  localDevUserId: '2',
  pageSize: 6,
  demoClock: null
}
