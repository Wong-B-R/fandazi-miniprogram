const { buildMubarakParties } = require('../../mock/combined-seed')
const STORAGE_KEY = 'fdz_week2_combined_parties_v1';
const SESSION_KEY = 'fdz_week2_combined_session_v1';
const PROFILE_KEY = 'fdz_week2_combined_profile_v1';
const FAIL_NEXT_KEY = 'fdz_week2_combined_fail_next';

const CANTEENS = [
  { id: '1', name: '荔山食堂' },
  { id: '2', name: '实验食堂' },
  { id: '3', name: '欣园食堂' },
];

const clone = (value) => JSON.parse(JSON.stringify(value));
const wait = () => new Promise((resolve) => setTimeout(resolve, 80));

function fail(status, message, fieldErrors = null) {
  const error = new Error(message);
  error.status = status;
  error.fieldErrors = fieldErrors;
  throw error;
}

function maybeFail() {
  if (wx.getStorageSync(FAIL_NEXT_KEY) === '1') {
    wx.removeStorageSync(FAIL_NEXT_KEY);
    fail(0, '网络连接失败，请重试');
  }
}

function atOffset(days, hour, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function member(id, name) {
  return { id, name };
}

function seedParties() {
  return [
    {
      id: 'c1', mealTime: atOffset(1, 12), canteenId: '1', canteenName: '荔山食堂', stallName: '一楼粤菜窗口',
      capacity: 4, memberCount: 2, paymentMethod: 'AA', remark: '不吃辣的同学也可以来', status: 'RECRUITING',
      creatorId: 'me', hostName: '我', memberIds: ['me', 'u2'], members: [member('me', '我'), member('u2', '林同学')],
      membershipStatus: 'HOST', createdAt: atOffset(-1, 10), isHost: true,
    },
    {
      id: 'c2', mealTime: atOffset(3, 18, 30), canteenId: '2', canteenName: '实验食堂', stallName: '二楼自选窗口',
      capacity: 4, memberCount: 4, paymentMethod: 'SEPARATE', remark: '', status: 'FULL', creatorId: 'me', hostName: '我',
      memberIds: ['me', 'u2', 'u3', 'u4'], members: [member('me', '我'), member('u2', '林同学'), member('u3', '陈同学'), member('u4', '周同学')],
      membershipStatus: 'HOST', createdAt: atOffset(-2, 9), isHost: true,
    },
    {
      id: 'c3', mealTime: atOffset(-2, 12), canteenId: '3', canteenName: '欣园食堂', stallName: '一楼粉面窗口',
      capacity: 3, memberCount: 2, paymentMethod: 'AA', remark: '', status: 'FINISHED', creatorId: 'me', hostName: '我',
      memberIds: ['me', 'u3'], members: [member('me', '我'), member('u3', '陈同学')], membershipStatus: 'HOST',
      createdAt: atOffset(-4, 8), isHost: true,
    },
    {
      id: 'c4', mealTime: atOffset(2, 11, 30), canteenId: '1', canteenName: '荔山食堂', stallName: '三楼川菜窗口',
      capacity: 5, memberCount: 2, paymentMethod: 'HOST_PAY', remark: '临时有事，已取消', status: 'CANCELLED', creatorId: 'me', hostName: '我',
      memberIds: ['me', 'u4'], members: [member('me', '我'), member('u4', '周同学')], membershipStatus: 'HOST',
      createdAt: atOffset(-3, 15), isHost: true,
    },
    {
      id: 'j1', mealTime: atOffset(1, 12, 30), canteenId: '2', canteenName: '实验食堂', stallName: '二楼麻辣香锅',
      capacity: 4, memberCount: 3, paymentMethod: 'AA', remark: '食堂门口集合', status: 'RECRUITING', creatorId: 'u8', hostName: '王冰蕊',
      memberIds: ['u8', 'u2', 'me'], members: [member('u8', '王冰蕊'), member('u2', '林同学'), member('me', '我')],
      membershipStatus: 'JOINED', joinedAt: atOffset(-1, 18), createdAt: atOffset(-2, 12), isHost: false,
    },
    {
      id: 'j2', mealTime: atOffset(2, 18), canteenId: '3', canteenName: '欣园食堂', stallName: '一楼烧腊窗口',
      capacity: 6, memberCount: 6, paymentMethod: 'SEPARATE', remark: '', status: 'FULL', creatorId: 'u9', hostName: '赵同学',
      memberIds: ['u9', 'u2', 'u3', 'u4', 'u5', 'me'],
      members: [member('u9', '赵同学'), member('u2', '林同学'), member('u3', '陈同学'), member('u4', '周同学'), member('u5', '许同学'), member('me', '我')],
      membershipStatus: 'JOINED', joinedAt: atOffset(-1, 16), createdAt: atOffset(-3, 12), isHost: false,
    },
    {
      id: 'j3', mealTime: atOffset(4, 12), canteenId: '1', canteenName: '荔山食堂', stallName: '三楼粤菜窗口',
      capacity: 4, memberCount: 3, paymentMethod: 'AA', remark: '', status: 'RECRUITING', creatorId: 'u10', hostName: '吴同学',
      memberIds: ['u10', 'u2', 'u3'], members: [member('u10', '吴同学'), member('u2', '林同学'), member('u3', '陈同学')],
      membershipStatus: 'EXITED', joinedAt: atOffset(-5, 12), leftAt: atOffset(-1, 9), createdAt: atOffset(-5, 10), isHost: false,
    },
    {
      id: 'j4', mealTime: atOffset(-1, 18), canteenId: '2', canteenName: '实验食堂', stallName: '一楼汉堡店',
      capacity: 4, memberCount: 3, paymentMethod: 'AA', remark: '', status: 'FINISHED', creatorId: 'u11', hostName: '郑同学',
      memberIds: ['u11', 'u2', 'me'], members: [member('u11', '郑同学'), member('u2', '林同学'), member('me', '我')],
      membershipStatus: 'JOINED', joinedAt: atOffset(-3, 12), createdAt: atOffset(-4, 10), isHost: false,
    },
    {
      id: 'j5', mealTime: atOffset(1, 17, 30), canteenId: '3', canteenName: '欣园食堂', stallName: '二楼汤粉窗口',
      capacity: 4, memberCount: 2, paymentMethod: 'AA', remark: '', status: 'CANCELLED', creatorId: 'u12', hostName: '孙同学',
      memberIds: ['u12', 'me'], members: [member('u12', '孙同学'), member('me', '我')], membershipStatus: 'JOINED',
      joinedAt: atOffset(-2, 12), createdAt: atOffset(-3, 10), isHost: false,
    },
  ];
}

function refreshParty(party) {
  const result = { ...party, leftAt: party.leftAt || party.exitedAt || null };
  result.memberCount = result.memberIds.length;
  if (result.status !== 'CANCELLED') {
    result.status = new Date(result.mealTime) <= new Date() ? 'FINISHED'
      : result.memberCount >= result.capacity ? 'FULL' : 'RECRUITING';
  }
  return result;
}
function requireAccess() {
  const session = wx.getStorageSync(SESSION_KEY) || { loggedIn: true, verified: true, accountStatus: 'NORMAL' };
  if (!session.loggedIn) fail(401, '请先登录');
  if (!session.verified) fail(403, '请先完成校园认证');
  if (session.accountStatus !== 'NORMAL') fail(403, '当前账户暂不能参加或发起饭局');
}

function readParties() {
  const saved = wx.getStorageSync(STORAGE_KEY);
  if (Array.isArray(saved)) return saved.map(refreshParty);
  const seed = seedParties().concat(buildMubarakParties()).map(refreshParty);
  wx.setStorageSync(STORAGE_KEY, seed);
  return seed;
}

function writeParties(parties) {
  wx.setStorageSync(STORAGE_KEY, parties);
}

function pageResult(items, page, pageSize) {
  const total = items.length;
  const start = (page - 1) * pageSize;
  return { list: clone(items.slice(start, start + pageSize)), total, page, pageSize, hasMore: start + pageSize < total };
}

function activeRecord(party) {
  return party.membershipStatus === 'JOINED'
    && party.memberIds.includes('me')
    && ['OPEN', 'RECRUITING', 'FULL'].includes(party.status)
    && new Date(party.mealTime) > new Date();
}

function readProfile() {
  const saved = wx.getStorageSync(PROFILE_KEY);
  return saved && typeof saved === 'object'
    ? { userId: 'me', creditScore: 100, violationRecords: [], tasteTags: [], ...saved }
    : { userId: 'me', creditScore: 100, violationRecords: [], tasteTags: [] };
}

function recordLateExit(partyId, occurredAt) {
  const profile = readProfile();
  if (!Array.isArray(profile.violationRecords)) profile.violationRecords = [];
  const eventKey = `LATE_EXIT:${partyId}`;
  if (profile.violationRecords.some((item) => (item.eventKey || item.event_key) === eventKey)) return false;
  profile.violationRecords.push({ eventKey, partyId: String(partyId), eventType: 'LATE_EXIT', occurredAt, creditChange: 0, creditAppliedAt: null });
  wx.setStorageSync(PROFILE_KEY, profile);
  return true;
}

const mockStore = {
  async getSession() {
    await wait();
    maybeFail();
    const saved = wx.getStorageSync(SESSION_KEY);
    return saved || { userId: 'me', nickname: '我', loggedIn: true, verified: true, accountStatus: 'NORMAL' };
  },

  async getProfile() {
    await wait();
    maybeFail();
    return clone(readProfile());
  },

  async getCanteens() {
    await wait();
    maybeFail();
    return clone(CANTEENS);
  },

  async createParty(payload) {
    await wait();
    maybeFail();
    requireAccess();
    const canteen = CANTEENS.find((item) => item.id === String(payload.canteenId));
    const fieldErrors = {};
    if (!canteen) fieldErrors.canteenId = '请选择有效食堂';
    if (!Number.isInteger(payload.maxCount) || payload.maxCount < 2 || payload.maxCount > 6) fieldErrors.maxCount = '人数上限只能设置为 2～6 人';
    if (!payload.mealTime || new Date(payload.mealTime) <= new Date()) fieldErrors.mealTime = '约饭时间必须晚于当前时间';
    if (!['AA', 'SEPARATE', 'HOST_PAY'].includes(payload.payType)) fieldErrors.payType = '请选择付款方式';
    if (Object.keys(fieldErrors).length) fail(400, '请检查表单信息', fieldErrors);
    const parties = readParties();
    const now = new Date().toISOString();
    const party = {
      id: String(Date.now()), mealTime: new Date(payload.mealTime).toISOString(), canteenId: canteen.id, canteenName: canteen.name,
      stallName: payload.windowName || '', capacity: payload.maxCount, memberCount: 1, paymentMethod: payload.payType,
      remark: payload.remark || '', status: 'RECRUITING', creatorId: 'me', hostName: '我', memberIds: ['me'],
      members: [member('me', '我')], membershipStatus: 'HOST', joinedAt: now, createdAt: now, isHost: true,
    };
    parties.unshift(party);
    writeParties(parties);
    return clone(party);
  },

  async listMyParties({ tab = 'created', page = 1, pageSize = 3, currentOnly = false } = {}) {
    await wait();
    maybeFail();
    const unique = new Map(readParties().map((party) => [String(party.id), party]));
    let items = [...unique.values()].filter((party) => (
      tab === 'created' ? party.isHost : !party.isHost && ['JOINED', 'EXITED'].includes(party.membershipStatus)
    ));
    if (tab === 'joined' && currentOnly) items = items.filter(activeRecord);
    items.sort((a, b) => {
      const aTime = tab === 'joined' ? a.joinedAt || a.createdAt || a.mealTime : a.createdAt || a.mealTime;
      const bTime = tab === 'joined' ? b.joinedAt || b.createdAt || b.mealTime : b.createdAt || b.mealTime;
      return new Date(bTime) - new Date(aTime) || String(b.id).localeCompare(String(a.id));
    });
    return pageResult(items, page, pageSize);
  },

  async getParty(id) {
    await wait();
    maybeFail();
    const party = readParties().find((item) => String(item.id) === String(id));
    if (!party) fail(404, '饭局不存在');
    return clone(party);
  },

  async exitParty(id) {
    await wait();
    maybeFail();
    const parties = readParties();
    const party = parties.find((item) => String(item.id) === String(id));
    if (!party) fail(404, '饭局不存在');
    if (party.isHost) fail(403, '发起人请使用取消饭局');
    if (party.membershipStatus !== 'JOINED') fail(403, '你已退出该饭局，请勿重复操作');
    if (!['OPEN', 'RECRUITING', 'FULL'].includes(party.status) || new Date(party.mealTime) <= new Date()) fail(409, '饭局当前状态或时间不允许退出');
    if (!party.memberIds.includes('me')) fail(403, '你已不在当前成员名单中');
    const now = new Date().toISOString();
    const remaining = new Date(party.mealTime) - Date.now();
    const lateExit = remaining > 0 && remaining < 3600000;
    party.memberIds = party.memberIds.filter((userId) => userId !== 'me');
    party.members = party.members.filter((item) => item.id !== 'me');
    party.memberCount = party.memberIds.length;
    party.membershipStatus = 'EXITED';
    party.leftAt = now;
    const lateExitRecorded = lateExit ? recordLateExit(id, now) : false;
    if (party.status === 'FULL') party.status = 'RECRUITING';
    writeParties(parties);
    return { party: clone(party), lateExitRecorded, creditChange: 0, isPenalized: false };
  },

  async cancelParty(id) {
    await wait();
    maybeFail();
    const parties = readParties();
    const party = parties.find((item) => String(item.id) === String(id));
    if (!party) fail(404, '饭局不存在');
    if (!party.isHost) fail(403, '只有饭局发起人可以取消饭局');
    if (!['OPEN', 'RECRUITING', 'FULL'].includes(party.status)) fail(409, '已取消或已结束的饭局不能重复取消');
    if (new Date(party.mealTime) <= new Date()) fail(409, '已到约饭时间，不能再取消饭局');
    party.status = 'CANCELLED';
    party.cancelledAt = new Date().toISOString();
    writeParties(parties);
    return clone(party);
  },
};

// 合并预览：列表、加入和重置补充在同一数据源上，退出/取消沿用陈国鋆实现。
mockStore.listAll = async function () {
  await wait(); maybeFail();
  return clone(readParties());
};
mockStore.joinParty = async function (id) {
  await wait(); maybeFail(); requireAccess();
  const parties = readParties();
  const party = parties.find((item) => String(item.id) === String(id));
  if (!party) fail(404, '饭局不存在');
  if (party.memberIds.includes('me')) fail(409, '你已经加入这个饭局');
  if (party.status === 'CANCELLED') fail(409, '饭局已取消');
  if (new Date(party.mealTime) <= new Date()) fail(409, '饭局已开始，无法加入');
  if (party.memberIds.length >= party.capacity) fail(409, '饭局已满');
  party.memberIds.push('me');
  party.members.push({ id: 'me', name: '我', avatar: '/assets/avatars/a6.png', taste: '清淡' });
  party.memberCount = party.memberIds.length;
  party.membershipStatus = 'JOINED';
  party.joinedAt = new Date().toISOString();
  party.leftAt = null;
  party.exitedAt = null;
  party.status = party.memberCount >= party.capacity ? 'FULL' : 'RECRUITING';
  writeParties(parties);
  return clone(party);
};
mockStore.reset = function () {
  wx.removeStorageSync(STORAGE_KEY);
  wx.removeStorageSync(PROFILE_KEY);
  wx.removeStorageSync(SESSION_KEY);
  wx.removeStorageSync(FAIL_NEXT_KEY);
  return clone(readParties());
};
module.exports = { CANTEENS, mockStore };
