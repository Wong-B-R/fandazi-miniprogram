const { at, nextDay } = require('./time')

const halls = [
  { id: 'lishan', name: '荔山食堂', campus: '粤海校区' },
  { id: 'xinyuan', name: '欣园食堂', campus: '粤海校区' },
  { id: 'lab', name: '实验食堂', campus: '粤海校区' }
]
const windows = [
  { id: 'crispy', hallId: 'lishan', floor: '三楼', name: '香酥鸡腿窗口' },
  { id: 'glaze', hallId: 'lishan', floor: '三楼', name: '蜜汁烧腊窗口' },
  { id: 'homefood', hallId: 'lishan', floor: '二楼', name: '家常快餐窗口' },
  { id: 'tomato-window', hallId: 'xinyuan', floor: '一楼', name: '一楼快餐' },
  { id: 'spicy', hallId: 'lishan', floor: '三楼', name: '麻辣香锅窗口' },
  { id: 'noodles', hallId: 'lishan', floor: '三楼', name: '重庆小面窗口' },
  { id: 'xy-home', hallId: 'xinyuan', floor: '二楼', name: '家常快餐窗口' },
  { id: 'xy-noodle', hallId: 'xinyuan', floor: '二楼', name: '面食窗口' },
  { id: 'lab-window', hallId: 'lab', floor: '二楼', name: '家常快餐窗口' }
]
const dishes = [
  { id: 'chicken', name: '香酥鸡腿饭', windowId: 'crispy', photo: '' },
  { id: 'wings', name: '蜜汁鸡翅', windowId: 'glaze', photo: '' },
  { id: 'tomato', name: '番茄鸡蛋饭', windowId: 'tomato-window', photo: '' },
  { id: 'tomato-lishan', name: '番茄鸡蛋饭', windowId: 'homefood', photo: '' },
  { id: 'rice', name: '现蒸白米饭', windowId: 'homefood', photo: '' }
]
const demo = { id: 'demo', name: '小林', phone: '138 **** 8000', credit: 100, campus: { state: 'approved', school: '深圳大学', kind: '学生证' } }
const wang = { id: 'wang', name: '王沐晨' }
const zhou = { id: 'zhou', name: '周同学' }

function person(user, windowId) {
  return { userId: user.id, name: user.name, windowId, joinedAt: Date.now() }
}

function meal(options) {
  return Object.assign({
    hostId: wang.id, hostName: wang.name, capacity: 4, windowIds: ['crispy'], hallId: 'lishan',
    spot: '三楼楼梯口', notes: '12:10 在三楼楼梯口碰头。想吃鸡腿饭的可以一起排队，点完餐再找座。',
    members: [person(wang, 'crispy'), person(zhou, 'crispy')], exits: [], createdAt: Date.now() - 120000
  }, options)
}

function initial() {
  return {
    profile: demo, accounts: { demo },
    halls, windows, dishes,
    meals: [
      meal({ id: 'lunch', name: '周五中午一起吃鸡腿', startsAt: nextDay(5, 12, 10) }),
      meal({ id: 'wings-full', name: '下课去吃蜜汁鸡翅', startsAt: nextDay(5, 18, 15), windowIds: ['glaze'], notes: '在三楼楼梯口集合，点餐后一起找座。', members: [person(wang, 'glaze'), person(zhou, 'glaze'), person({ id: 'zhao', name: '赵同学' }, 'glaze'), person({ id: 'chen', name: '陈同学' }, 'glaze')] }),
      meal({ id: 'weekend', name: '周六一起吃个便饭', hallId: 'xinyuan', startsAt: nextDay(6, 12, 30), windowIds: ['xy-home'], spot: '二楼入口', notes: '到了二楼入口见。', members: [person(wang, 'xy-home'), person(zhou, 'xy-home')] }),
      meal({ id: 'cancelled', name: '晚课前吃碗饭', hallId: 'lab', startsAt: nextDay(6, 17, 40), windowIds: ['lab-window'], spot: '二楼入口', notes: '二楼入口碰头。', cancelled: true, members: [person(wang, 'lab-window')] }),
      meal({ id: 'past', name: '下课去吃番茄鸡蛋饭', hallId: 'xinyuan', startsAt: at(-2, 12, 10), windowIds: ['tomato-window'], spot: '一楼入口', notes: '下课后在东门见，晚到就在群里说一声。', members: [person(wang, 'tomato-window'), person(demo, 'tomato-window')] }),
      meal({ id: 'gone', name: '周二晚饭拼个桌', hallId: 'xinyuan', startsAt: at(-4, 18, 15), windowIds: ['tomato-window'], spot: '一楼入口', notes: '我会提前在门口等大家。', members: [person(wang, 'tomato-window')], exits: [{ userId: 'demo', at: at(-4, 15, 0), late: false }] })
    ],
    chat: { lunch: [
      { id: 'chat-1', userId: 'wang', name: '王沐晨', text: '我在集合点', kind:'QUICK', phraseCode:'G1_0', phraseVersion:1, time: Date.now() - 240000 },
      { id: 'chat-2', userId: 'zhou', name: '周同学', text: '我出发了', kind:'DEPART', time: Date.now() - 120000 }
    ] },
    reviews: [
      ...sampleReviews('chicken', ['鸡皮很脆，趁热吃最好。','米饭软硬刚好。','鸡腿个头大，酱汁偏甜。','青菜清爽，正好解腻。','午餐高峰等了一会儿。','外脆里嫩，推荐。','配菜可以再多一点。','鸡腿刚出锅，很香。','酱汁拌饭很好吃。','饭量很足。'], 6),
      ...sampleReviews('wings', ['蜜汁很香。','鸡翅烤得刚好。','配米饭很下饭。','外皮有焦糖香。','稍微有点甜。','分量适中。','想多加一点酱。','中午排队有点久。'], 4),
      ...sampleReviews('tomato', ['番茄汁很浓。','鸡蛋嫩，拌饭很香。','酸甜适中。','米饭稍软。','鸡蛋可以再多一点。','出餐很快。'], 2),
      ...sampleReviews('tomato-lishan', ['番茄新鲜。','热乎乎的很好吃。','汤汁很足。','口味偏甜。','份量刚好。','配菜清淡。'], 2),
      { id: 'rev-1', userId: 'zhou', author: '周同学', dishId: 'chicken', stars: 5, text: '鸡腿份量很实在，配的青菜也新鲜。', photos: [], createdAt: at(-1, 12, 45) },
      { id: 'rev-2', userId: 'wang', author: '王沐晨', dishId: 'chicken', stars: 5, text: '脆皮够香，喜欢微辣可以加点小米椒。', photos: [], createdAt: at(-3, 13, 30) }
    ],
    notifications: [
      { id: 'notice-1', kind: 'cert', ownerId: 'demo', title: '校园认证已通过', body: '现在可以发起和加入饭局', time: at(-1, 11, 40), read: false },
      { id: 'notice-2', kind: 'cancel', ownerId: 'demo', mealId: 'cancelled', title: '晚课前吃碗饭已取消', body: '发起人取消了这场饭局', time: at(-1, 10, 30), read: false }
    ],
    reminders: [], checkins: [
      {mealId:'lunch',userId:'wang',action:'arrived'},
      {mealId:'lunch',userId:'zhou',action:'going'}
    ]
  }
}

module.exports = { initial, person }

function sampleReviews(dishId, comments, fiveStars) {
  return comments.map((text, i) => ({
    id: 'sample-' + dishId + '-' + i, userId: 'sample-' + i,
    author: '李陈林孙何黄温肖梁吴'[i] + '同学', dishId, text,
    stars: i < fiveStars ? 5 : 4, photos: [], createdAt: at(-4-i, 12, 15)
  }))
}
