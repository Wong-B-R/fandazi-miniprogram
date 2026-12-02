const { mockStore } = require('./store.js');

const API_PATHS = {
  session: '/api/me/identity',
  canteens: '/api/canteens',
  myCreated: '/api/me/parties/created',
  myJoined: '/api/me/parties/joined',
  create: '/api/parties',
  detail: '/api/parties/{partyId}',
  exit: '/api/parties/{partyId}/members/me',
  cancel: '/api/parties/{partyId}/cancel',
};

// 此项目用于合并预览，统一使用本地数据；真实接口另行联调。
function config() { return { mode: 'mock', baseUrl: '' }; }

function isMockMode() {
  return config().mode !== 'remote';
}

class ApiError extends Error {
  constructor(message, { status = 0, code = null, fieldErrors = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

function request(path, { method = 'GET', query = null, body = null } = {}) {
  const { baseUrl } = config();
  if (!baseUrl) return Promise.reject(new ApiError('尚未配置后端运行地址', { status: 503 }));
  const queryString = Object.entries(query || {})
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  const token = wx.getStorageSync('fdz_auth_token') || wx.getStorageSync('accessToken') || '';
  const header = { Accept: 'application/json' };
  if (body !== null) header['Content-Type'] = 'application/json';
  if (token) header.Authorization = `Bearer ${token}`;
  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl}${path}${queryString ? `?${queryString}` : ''}`,
      method,
      header,
      data: body || undefined,
      success(response) {
        const payload = response.data;
        if (response.statusCode < 200 || response.statusCode >= 300) {
          reject(new ApiError(payload?.message || payload?.msg || `请求失败（${response.statusCode}）`, {
            status: response.statusCode,
            code: payload?.code,
            fieldErrors: payload?.fieldErrors || payload?.errors || null,
          }));
          return;
        }
        if (payload && typeof payload.code !== 'undefined' && ![0, 200, 201, '0', '200', '201', 'SUCCESS'].includes(payload.code)) {
          reject(new ApiError(payload.message || payload.msg || '操作未完成', {
            status: response.statusCode,
            code: payload.code,
            fieldErrors: payload.fieldErrors || payload.errors || null,
          }));
          return;
        }
        resolve(payload);
      },
      fail() {
        reject(new ApiError('网络连接失败，请稍后重试'));
      },
    });
  });
}

function unwrap(payload) {
  return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

function normalizePayment(value) {
  const key = String(value ?? 'AA').toUpperCase();
  return ({ '1': 'AA', '2': 'SEPARATE', '3': 'HOST_PAY' })[key] || key;
}

function normalizeParty(raw = {}) {
  const members = (raw.members || raw.memberList || []).map((item) => (
    typeof item === 'string' || typeof item === 'number'
      ? { id: String(item), name: '同学' }
      : { ...item, id: String(item.id ?? item.userId ?? item.user_id ?? ''), name: item.name || item.nickname || '同学' }
  ));
  const memberIds = (raw.memberIds || raw.member_ids || members.map((item) => item.id)).map(String);
  const role = String(raw.role || raw.membershipStatus || raw.memberStatus || raw.recordStatus || '').toUpperCase();
  const joinedAt = raw.joinedAt || raw.joined_at || null;
  const leftAt = raw.leftAt || raw.left_at || raw.exitedAt || null;
  const ownerId = String(raw.ownerId ?? raw.owner_id ?? raw.creatorId ?? raw.creator_id ?? '');
  const viewer = raw.viewer || {};
  const explicitHost = raw.isHost ?? raw.isOwner ?? viewer.isHost ?? viewer.isOwner;
  return {
    ...raw,
    id: String(raw.id ?? raw.partyId ?? raw.party_id ?? ''),
    mealTime: raw.mealTime || raw.meal_time,
    canteenId: String(raw.canteenId ?? raw.canteen_id ?? raw.canteen?.id ?? ''),
    canteenName: raw.canteenName || raw.canteen_name || raw.canteen?.name || (typeof raw.canteen === 'string' ? raw.canteen : ''),
    stallName: raw.stallName || raw.stall_name || raw.windowName || raw.window_name || raw.spot || '',
    capacity: Number(raw.capacity ?? raw.maxCount ?? raw.max_count ?? raw.max ?? 0),
    memberCount: Number(raw.memberCount ?? raw.currentMemberCount ?? raw.currentCount ?? raw.current_count ?? raw.count ?? memberIds.length),
    paymentMethod: normalizePayment(raw.paymentMethod ?? raw.payment_method ?? raw.payType ?? raw.pay_type ?? raw.pay ?? 'AA'),
    remark: raw.remark || raw.note || '',
    status: String(raw.status ?? raw.partyStatus ?? raw.party_status ?? 'RECRUITING').toUpperCase(),
    hostName: raw.hostName || raw.creatorName || raw.ownerName || raw.host || raw.owner?.nickname || '发起人',
    ownerId,
    members,
    memberIds,
    joinedAt,
    leftAt,
    canQuit: raw.canQuit ?? viewer.canQuit,
    canCancel: raw.canCancel ?? viewer.canCancel,
    isHost: Boolean(explicitHost ?? (role === 'HOST' || ownerId === 'me')),
    membershipStatus: leftAt ? 'EXITED' : role || 'JOINED',
  };
}

function normalizePage(payload) {
  const data = unwrap(payload);
  if (Array.isArray(data)) return { list: data.map(normalizeParty), total: data.length, page: 1, pageSize: data.length, hasMore: false };
  const rows = data?.records || data?.list || data?.items || data?.content || data?.rows || [];
  const page = Number(data?.page ?? data?.current ?? 1);
  const pageSize = Number(data?.pageSize ?? data?.size ?? (rows.length || 1));
  const total = Number(data?.total ?? data?.totalCount ?? rows.length);
  return { list: rows.map(normalizeParty), total, page, pageSize, hasMore: data?.hasMore ?? (page * pageSize < total) };
}

function pathWithId(name, id) {
  return API_PATHS[name].replace('{partyId}', encodeURIComponent(id));
}

async function getSession() {
  if (isMockMode()) return mockStore.getSession();
  const data = unwrap(await request(API_PATHS.session));
  const verifyStatus = String(data.verifyStatus ?? data.verify_status ?? data.verificationStatus ?? '').toUpperCase();
  const verifiedValue = data.verified ?? data.campusVerified ?? data.certified;
  const verified = verifiedValue === undefined
    ? ['VERIFIED', 'APPROVED', 'PASSED', '2'].includes(verifyStatus)
    : [true, 1, '1', 'true', 'TRUE'].includes(verifiedValue);
  const rawAccountStatus = data.accountStatus ?? data.account_status ?? data.userStatus ?? data.status ?? 'NORMAL';
  const accountStatus = ({ '0': 'BANNED', '1': 'NORMAL', '2': 'RESTRICTED' })[String(rawAccountStatus)] || String(rawAccountStatus).toUpperCase();
  return { ...data, userId: String(data.userId ?? data.user_id ?? data.id ?? ''), loggedIn: data.loggedIn ?? true, verified, accountStatus };
}

async function getProfile() {
  if (isMockMode()) return mockStore.getProfile();
  return null;
}

async function getCanteens() {
  if (isMockMode()) return mockStore.getCanteens();
  const data = unwrap(await request(API_PATHS.canteens));
  const rows = Array.isArray(data) ? data : data?.records || data?.list || [];
  return rows.filter((item) => item.enabled !== 0 && item.enabled !== false).map((item) => ({
    id: String(item.id ?? item.canteenId ?? item.canteen_id ?? ''),
    name: item.name || item.canteenName || item.canteen_name || '',
  }));
}

async function createParty(payload) {
  if (isMockMode()) return mockStore.createParty(payload);
  return normalizeParty(unwrap(await request(API_PATHS.create, { method: 'POST', body: payload })));
}

async function listMyParties(params = {}) {
  if (isMockMode()) return mockStore.listMyParties(params);
  const { tab = 'created', page = 1, pageSize = 3, currentOnly = false } = params;
  const query = { page, pageSize };
  if (tab === 'joined') query.includeHistory = !currentOnly;
  const result = normalizePage(await request(tab === 'created' ? API_PATHS.myCreated : API_PATHS.myJoined, { query }));
  result.list = result.list.map((party) => ({ ...party, isHost: tab === 'created', membershipStatus: tab === 'created' ? 'HOST' : party.membershipStatus }));
  return result;
}

async function getPartyDetail(id) {
  if (isMockMode()) return mockStore.getParty(id);
  return normalizeParty(unwrap(await request(pathWithId('detail', id))));
}

async function exitParty(id) {
  if (isMockMode()) return mockStore.exitParty(id);
  const result = unwrap(await request(pathWithId('exit', id), { method: 'DELETE' }));
  if (result?.party) return { ...result, party: normalizeParty(result.party) };
  if (result?.id || result?.partyId || result?.party_id) return { ...result, party: normalizeParty(result) };
  return result;
}

async function cancelParty(id) {
  if (isMockMode()) return mockStore.cancelParty(id);
  const result = unwrap(await request(pathWithId('cancel', id), { method: 'POST' }));
  if (result?.party) return { ...result, party: normalizeParty(result.party) };
  return result ? normalizeParty(result) : result;
}

module.exports = {
  ApiError,
  isMockMode,
  getSession,
  getProfile,
  getCanteens,
  createParty,
  listMyParties,
  getPartyDetail,
  exitParty,
  cancelParty,
};
