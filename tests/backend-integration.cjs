const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
const records = new Map(), exchanges = [], results = [], notices = [];
const copy = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
global.wx = {
  getStorageSync: key => records.get(key),
  setStorageSync: (key, value) => records.set(key, value),
  removeStorageSync: key => records.delete(key),
  stopPullDownRefresh() {},
  showToast: value => notices.push(value),
  showModal: options => options.success({ confirm: true }),
  navigateTo() {}, switchTab() {},
  request(options) {
    fetch(options.url, { method: options.method, headers: options.header, signal: AbortSignal.timeout(15000), body: options.method === 'GET' ? undefined : JSON.stringify(options.data || {}) })
      .then(async response => {
        const data = await response.json();
        exchanges.push({ method: options.method, path: new URL(options.url).pathname + new URL(options.url).search, request: options.method === 'GET' ? null : options.data, status: response.status, response: data });
        options.success({ statusCode: response.status, data });
      }).catch(error => options.fail(error));
  }
};
const config = require('../config/index');
config.useMock = false;
config.baseURL = process.env.BACKEND_BASE_URL || config.baseURL;
const http = require('../api/request'), api = require('../utils/chen/api'), native = require('../api/dinner');
const { toCardVM, toDetailVM } = require('../utils/view');
async function asUser(id) { config.localDevUserId = String(id); http.clearAuth(); await http.ensureAuth(); }
async function check(name, fn) { await fn(); results.push({ name, passed: true }); console.log('PASS', name); }
function page(relative) {
  let definition;
  global.Page = value => { definition = value; };
  const full = path.join(root, relative); delete require.cache[require.resolve(full)]; require(full);
  const instance = { data: copy(definition.data), setData(patch) { for (const [key, value] of Object.entries(patch)) { const keys = key.split('.'); let target = this.data; for (const part of keys.slice(0, -1)) target = target[part] ||= {}; target[keys.at(-1)] = copy(value); } } };
  for (const [key, value] of Object.entries(definition)) if (typeof value === 'function') instance[key] = value.bind(instance);
  return instance;
}
let created;
(async () => {
  await asUser(1);
  await check('Real identity/profile/canteen responses accepted as OK', async () => {
    const session = await api.getSession(), profile = await api.getProfile(), canteens = await api.getCanteens();
    assert.equal(session.userId, '1'); assert(session.verified && profile.profileCompleted);
    assert.equal(canteens.length, 3); assert(canteens.every(x => /^[1-9][0-9]*$/.test(x.id)));
    const account = page('pages/account/account.js'); await account.loadAccount();
    assert.equal(account.data.error, ''); assert.equal(account.data.isMock, false); assert(account.data.tasteTags.includes('LIGHT'));
  });
  await check('Existing publish page -> canonical fields -> database-backed detail', async () => {
    const create = page('pages/create/create.js'); await create.loadPage(); assert(create.data.canPublish);
    const future = new Date(Date.now() + 2 * 86400000);
    const two = x => String(x).padStart(2, '0');
    create.setData({ mealDate: `${future.getFullYear()}-${two(future.getMonth()+1)}-${two(future.getDate())}`, mealTime: '12:30', canteenIndex: 0, windowName: '前后端联调窗口', maxCount: 4, payType: 'HOST_PAY', remark: 'HTTP integration' });
    await create.submit(); create.onUnload(); assert.equal(create.data.formError, '');
    const call = exchanges.findLast(x => x.method === 'POST' && x.path === '/api/parties');
    assert.equal(call.status, 201); assert.equal(call.request.capacity, 4); assert.equal(call.request.paymentMethod, 'OWNER_PAY'); assert.equal(call.request.stallName, '前后端联调窗口');
    created = call.response.data.partyId; assert(/^[1-9][0-9]*$/.test(created));
    const detail = await api.getPartyDetail(created); assert.equal(detail.paymentMethod, 'HOST_PAY'); assert.equal(detail.ownerId, '1');
  });
  await check('Square summaries use memberCount; actual dictionary IDs and server pagination', async () => {
    const list = await native.getDinners({ pageSize: 50 });
    const item = list.items.find(x => x.id === created); assert(item);
    const vm = toCardVM(item, list.now); assert.equal(vm.count, 1); assert.equal(vm.hostName, '发起同学');
    assert.equal(item.memberIds.length, 0); // No fabricated member IDs for a summary.
    config.pageSize = 1;
    const square = page('pages/list/list.js'); await square.fetch(true);
    assert.equal(square.data.error, false); assert.equal(square.data.items.length, 1); assert(square.data.hasMore);
    await square.onLoadMore(); assert.equal(square.data.items.length, 2); assert.equal(new Set(square.data.items.map(x => x.id)).size, 2);
    const calls = exchanges.filter(x => x.method === 'GET' && x.path.startsWith('/api/parties?'));
    assert(calls.some(x => x.path.includes('page=2')));
    config.pageSize = 6;
    const filtered = await native.getDinners({ canteen: '1', taste: '清淡', onlyOpen: true });
    assert(filtered.items.every(x => x.canteenName === '荔山餐厅'));
  });
  await asUser(2);
  await check('Detail join -> personal joined list with correct ownership and member state', async () => {
    let detail = await native.getDinner(created); assert.equal(toDetailVM(detail.dinner, detail.now).ctaType, 'join');
    await native.joinDinner(created);
    detail = await native.getDinner(created); const vm = toDetailVM(detail.dinner, detail.now);
    assert.equal(vm.count, 2); assert.equal(vm.ctaType, 'manage'); assert.equal(vm.isHost, false);
    const square = await native.getDinners({ pageSize: 50 });
    const card = square.items.find(x => x.id === created); assert(card && toCardVM(card, square.now).isJoined);
    const rows = await api.listMyParties({ tab: 'joined', pageSize: 50 });
    const mine = rows.list.find(x => x.id === created); assert(mine); assert.equal(mine.membershipStatus, 'JOINED'); assert.equal(mine.isHost, false);
  });
  await check('Existing my page exits remotely and retains history; rejoin clears leftAt', async () => {
    const mine = page('pages/my/my.js'); await mine.loadTab('joined', true);
    assert(mine.data.joined.list.some(x => x.id === created));
    await mine.requestExit({ detail: { id: created } });
    assert.equal(mine.data.joined.error, ''); assert.equal(mine.data.joined.list.find(x => x.id === created).membershipStatus, 'EXITED');
    assert(!(await api.listMyParties({ tab: 'joined', pageSize: 50, currentOnly: true })).list.some(x => x.id === created));
    await native.joinDinner(created);
    const rows = (await api.listMyParties({ tab: 'joined', pageSize: 50 })).list.filter(x => x.id === created);
    assert.equal(rows.length, 1); assert.equal(rows[0].leftAt, null);
  });
  await check('Backend field errors are mapped back to existing form field names', async () => {
    await assert.rejects(() => api.createParty({ mealTime: new Date(Date.now()+86400000).toISOString(), canteenId: '1', windowName: '', maxCount: 1, payType: 'AA' }), error => error.code === 'VALIDATION_FAILED' && Boolean(error.fieldErrors.maxCount));
  });
  await asUser(1);
  await check('Existing my page cancels remotely; detail and joined history agree', async () => {
    const mine = page('pages/my/my.js'); await mine.loadTab('created', true);
    // The fixture database may contain more than four records after previous runs.
    while (!mine.data.created.list.some(x => x.id === created) && mine.data.created.hasMore) await mine.loadTab('created', false);
    assert(mine.data.created.list.some(x => x.id === created));
    await mine.requestCancel({ detail: { id: created } });
    const detail = await native.getDinner(created); assert.equal(detail.dinner.cancelled, true); assert.equal(detail.dinner.memberCount, 2);
    assert.equal(toDetailVM(detail.dinner, detail.now).ctaType, 'disabled');
    await asUser(2);
    const history = (await api.listMyParties({ tab: 'joined', pageSize: 50 })).list.find(x => x.id === created);
    assert(history && history.status === 'CANCELLED' && history.leftAt === null);
  });
  await check('Keyword search uses all canonical pages without a made-up backend endpoint', async () => {
    const search = await native.getDinners({ keyword: '前后端联调窗口' }); assert(search.items.some(x => x.id === created));
    assert(exchanges.every(x => !x.path.startsWith('/api/dinners')));
  });
  const output = path.join(root, '.test-output'); fs.mkdirSync(output, { recursive: true });
  const safe = JSON.parse(JSON.stringify(exchanges, (key, value) => key === 'token' ? '[local test token hidden]' : value));
  fs.writeFileSync(path.join(output, 'backend-integration.json'), JSON.stringify({ scope: 'Existing page controllers after API adaptations and real wx.request transport against live backend; Node wx UI shim, not WeChat rendering/real-device acceptance.', passed: results.length, requestCount: exchanges.length, createdPartyId: created, results, requests: safe }, null, 2));
  console.log(JSON.stringify({ passed: results.length, requests: exchanges.length, createdPartyId: created }));
})().catch(error => { console.error(error); process.exitCode = 1; });
