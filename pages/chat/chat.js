const { getDinner } = require('../../api/dinner')
const { clock, meal } = require('../../utils/date')

Page({
  data: {
    id: '',
    group: { title: '临时群聊', count: 0 },
    messages: [],
    input: ''
  },

  onLoad: function (query) {
    const id = (query && query.id) || 'FD1120'
    const that = this
    this.setData({ id: id })
    getDinner(id).then(function (res) {
      const d = res.dinner
      that.setData({
        group: {
          title: d.canteenName + meal(d.startAt) + '局 · ' + d.memberIds.length + '人',
          count: d.memberIds.length
        },
        messages: [
          {
            id: 1,
            name: '王冰蕊',
            avatar: '/assets/avatars/a1.png',
            text: '12点食堂门口见，大家记得准时～',
            time: '11:58'
          }
        ]
      })
    }).catch(function () {
      that.setData({
        group: { title: '临时群聊', count: 0 }
      })
    })
  },

  onInput: function (e) {
    this.setData({ input: e.detail.value })
  },

  onSend: function () {
    const text = (this.data.input || '').trim()
    if (!text) return
    const messages = this.data.messages.concat([
      {
        id: this.data.messages.length + 1,
        name: '我',
        avatar: '/assets/avatars/a6.png',
        text: text,
        time: clock(new Date())
      }
    ])
    this.setData({ messages: messages, input: '' })
    wx.pageScrollTo({ scrollTop: 99999, duration: 180 })
  }
})
