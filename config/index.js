module.exports = {
  // true = 使用本地 mock；后端接口好了改成 false，并填 baseURL
  useMock: true,
  baseURL: 'https://api.fandazi.example.com',
  mockDelay: 320,
  pageSize: 6,
  // 合并预览使用实际时间，所有页面采用同一时钟
  demoClock: null
}
