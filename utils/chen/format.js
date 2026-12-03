function asDate(value) {
  if (value instanceof Date) return value;
  if (!value) return null;
  const normalized = typeof value === 'string' && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value)
    ? value.replace(/-/g, '/')
    : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function two(value) {
  return String(value).padStart(2, '0');
}

function formatMealTime(value) {
  const date = asDate(value);
  if (!date) return '时间待定';
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const days = Math.round((target - start) / 86400000);
  const time = `${two(date.getHours())}:${two(date.getMinutes())}`;
  if (days === 0) return `今天 ${time}`;
  if (days === 1) return `明天 ${time}`;
  if (days === 2) return `后天 ${time}`;
  const year = date.getFullYear() === now.getFullYear() ? '' : `${date.getFullYear()}年`;
  return `${year}${date.getMonth() + 1}月${date.getDate()}日 ${time}`;
}

function partyStatus(party) {
  const status = String(party && party.status ? party.status : 'RECRUITING').toUpperCase();
  const map = {
    OPEN: { key: 'OPEN', label: '报名中', className: 'open' },
    RECRUITING: { key: 'OPEN', label: '报名中', className: 'open' },
    '1': { key: 'OPEN', label: '报名中', className: 'open' },
    FULL: { key: 'FULL', label: '已满员', className: 'full' },
    '2': { key: 'FULL', label: '已满员', className: 'full' },
    CANCELLED: { key: 'CANCELLED', label: '已取消', className: 'cancelled' },
    CANCELED: { key: 'CANCELLED', label: '已取消', className: 'cancelled' },
    '3': { key: 'CANCELLED', label: '已取消', className: 'cancelled' },
    ENDED: { key: 'ENDED', label: '已结束', className: 'ended' },
    FINISHED: { key: 'ENDED', label: '已结束', className: 'ended' },
    '4': { key: 'ENDED', label: '已结束', className: 'ended' },
  };
  return map[status] || { key: status, label: party.status || '状态未知', className: 'ended' };
}

function paymentLabel(value) {
  const key = String(value === undefined || value === null ? 'AA' : value).toUpperCase();
  const map = {
    '1': 'AA', '2': '各付各的', '3': '发起人先付',
    AA: 'AA', SEPARATE: '各付各的', OWNER_PAY: '发起人先付', HOST_PAY: '发起人先付', HOST_TREAT: '发起人请客',
  };
  return map[key] || value || 'AA';
}

function canExitParty(party, now = new Date()) {
  const mealTime = asDate(party && party.mealTime);
  const status = partyStatus(party || {}).key;
  return !party.isHost
    && party.membershipStatus === 'JOINED'
    && party.canQuit !== false
    && ['OPEN', 'FULL'].includes(status)
    && Boolean(mealTime && mealTime > now);
}

function canCancelParty(party, now = new Date()) {
  const mealTime = asDate(party && party.mealTime);
  const status = partyStatus(party || {}).key;
  return Boolean(party.isHost)
    && party.canCancel !== false
    && ['OPEN', 'FULL'].includes(status)
    && Boolean(mealTime && mealTime > now);
}

function decorateParty(party) {
  const status = partyStatus(party);
  const exited = party.membershipStatus === 'EXITED';
  const members = Array.isArray(party.members) ? party.members : [];
  return {
    ...party,
    statusKey: status.key,
    statusText: status.label,
    statusClass: status.className,
    paymentText: paymentLabel(party.paymentMethod),
    mealTimeText: formatMealTime(party.mealTime),
    hostInitial: String(party.hostName || '发').slice(0, 1),
    exited,
    leftAtText: exited && party.leftAt ? formatMealTime(party.leftAt) : '',
    canExit: canExitParty(party),
    canCancel: canCancelParty(party),
    memberFaces: members.slice(0, 5).map((item) => ({
      id: item.id,
      name: item.name || item.nickname || '同学',
      initial: String(item.name || item.nickname || '同学').slice(0, 1),
    })),
  };
}

module.exports = {
  asDate,
  formatMealTime,
  partyStatus,
  paymentLabel,
  canExitParty,
  canCancelParty,
  decorateParty,
};
