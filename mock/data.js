const { at } = require('../utils/date')

const users = {
  u1: { id: 'u1', name: '王冰蕊', avatar: '/assets/avatars/a1.png', taste: '清淡', credit: '信用优秀，守时赴约' },
  u2: { id: 'u2', name: '陈同学', avatar: '/assets/avatars/a2.png', taste: '素食', credit: '信用优秀，守时赴约' },
  u3: { id: 'u3', name: '林同学', avatar: '/assets/avatars/a3.png', taste: '不吃辣', credit: '信用良好' },
  u4: { id: 'u4', name: '李同学', avatar: '/assets/avatars/a4.png', taste: '清淡', credit: '信用优秀，守时赴约' },
  u5: { id: 'u5', name: '赵同学', avatar: '/assets/avatars/a5.png', taste: '爱吃辣', credit: '信用良好' },
  u6: { id: 'u6', name: '周同学', avatar: '/assets/avatars/a6.png', taste: '清真', credit: '信用优秀，守时赴约' },
  me: { id: 'me', name: '我', avatar: '/assets/avatars/a6.png', taste: '清淡', credit: '信用优秀，守时赴约' }
}

const canteens = [
  { id: '', name: '全部' },
  { id: 'lishan', name: '荔山食堂' },
  { id: 'shiyan', name: '实验食堂' },
  { id: 'xinyuan', name: '欣园食堂' }
]

const tastes = ['不限', '清淡', '不吃辣', '辣', '素食', '清真']

function buildDinners() {
  return [
    {
      id: 'FD1120',
      title: '午饭搭个桌，快乐加一份',
      hostId: 'u1',
      canteenId: 'lishan',
      canteenName: '荔山食堂',
      window: '一楼快餐窗口',
      capacity: 4,
      memberIds: ['u1', 'u2', 'u3'],
      payment: 'AA',
      tastes: ['清淡', '不吃辣'],
      note: '12点在食堂门口集合，一起吃顿热乎的～',
      startAt: at(0, 12, 0),
      cancelled: false
    },
    {
      id: 'FD1130',
      title: '午饭搭个桌，快乐加一份',
      hostId: 'u2',
      canteenId: 'shiyan',
      canteenName: '实验食堂',
      window: '二楼小碗菜',
      capacity: 6,
      memberIds: ['u2', 'u3'],
      payment: 'AA',
      tastes: ['素食', '清淡'],
      note: '小碗菜窗口，想吃什么自己拿，AA 很方便。',
      startAt: at(0, 12, 30),
      cancelled: false
    },
    {
      id: 'FD1140',
      title: '午饭搭个桌，快乐加一份',
      hostId: 'u3',
      canteenId: 'xinyuan',
      canteenName: '欣园食堂',
      window: '大众快餐',
      capacity: 4,
      memberIds: ['u3', 'u4', 'u5', 'u6'],
      payment: 'AA',
      tastes: ['不吃辣'],
      note: '大众快餐，吃完还能顺路买杯奶茶。',
      startAt: at(0, 12, 0),
      cancelled: false
    },
    {
      id: 'FD1150',
      title: '午饭搭个桌，快乐加一份',
      hostId: 'u4',
      canteenId: 'lishan',
      canteenName: '荔山食堂',
      window: '一楼快餐窗口',
      capacity: 4,
      memberIds: ['u4', 'me'],
      payment: '各付各的',
      tastes: ['清淡'],
      note: '明天中午，想认识新朋友，社恐也没关系。',
      startAt: at(1, 12, 0),
      cancelled: false
    },
    {
      id: 'FD1160',
      title: '晚饭搭个桌，快乐加一份',
      hostId: 'u5',
      canteenId: 'shiyan',
      canteenName: '实验食堂',
      window: '二楼自选',
      capacity: 6,
      memberIds: ['u5', 'u1', 'u2', 'u3', 'u4'],
      payment: 'AA',
      tastes: ['辣', '素食'],
      note: '无辣不欢局，微辣也可以，欢迎来凑桌。',
      startAt: at(1, 18, 0),
      cancelled: false
    },
    {
      id: 'FD1108',
      title: '午饭搭个桌，快乐加一份',
      hostId: 'u2',
      canteenId: 'lishan',
      canteenName: '荔山食堂',
      window: '一楼快餐窗口',
      capacity: 4,
      memberIds: ['u2', 'u3', 'u4', 'me'],
      payment: 'AA',
      tastes: ['清淡'],
      note: '昨天的局，已经结束啦。',
      startAt: at(-1, 12, 0),
      cancelled: false
    },
    {
      id: 'FD1106',
      title: '晚饭搭个桌，快乐加一份',
      hostId: 'u3',
      canteenId: 'xinyuan',
      canteenName: '欣园食堂',
      window: '二楼自选',
      capacity: 4,
      memberIds: ['u3', 'u1', 'u2', 'u4'],
      payment: '各付各的',
      tastes: ['清淡', '素食'],
      note: '发起人临时有事，这场取消了。',
      startAt: at(0, 18, 30),
      cancelled: true
    }
  ]
}

module.exports = { users, canteens, tastes, buildDinners }
