const api = require('../../utils/chen/api.js');

function two(value) {
  return String(value).padStart(2, '0');
}

function localDateTime(dateText, timeText) {
  const date = dateText.split('-').map(Number);
  const time = timeText.split(':').map(Number);
  if (date.length !== 3 || time.length !== 2 || [...date, ...time].some(Number.isNaN)) return null;
  return new Date(date[0], date[1] - 1, date[2], time[0], time[1], 0, 0);
}

Page({
  data: {
    loading: true,
    loadError: '',
    session: null,
    canPublish: false,
    canteens: [],
    canteenIndex: -1,
    mealDate: '',
    mealTime: '',
    minDate: '',
    windowName: '',
    maxCount: 4,
    payTypes: [
      { value: 'AA', label: 'AA 制', desc: '成员平摊' },
      { value: 'SEPARATE', label: '各付各的', desc: '各自结算' },
      { value: 'HOST_PAY', label: '发起人先付', desc: '线下再协商' },
    ],
    payType: 'AA',
    remark: '',
    errors: {},
    formError: '',
    submitting: false,
  },

  onLoad() {
    const now = new Date();
    this.setData({ minDate: `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}` });
  },

  onShow() {
    this.loadPage();
  },

  onPullDownRefresh() {
    this.loadPage();
  },

  async loadPage() {
    if (this._loading) return;
    this._loading = true;
    this.setData({ loading: true, loadError: '' });
    try {
      const [session, canteens] = await Promise.all([api.getSession(), api.getCanteens()]);
      let canteenIndex = this.data.canteenIndex;
      const selected = this.data.canteens[canteenIndex];
      canteenIndex = selected ? canteens.findIndex((item) => item.id === selected.id) : -1;
      const canPublish = Boolean(session.loggedIn && session.verified && session.accountStatus === 'NORMAL' && session.profileCompleted !== false);
      this.setData({ session, canteens, canteenIndex, canPublish, formError: '' });
    } catch (error) {
      this.setData({ loadError: error.message || '页面加载失败，请重试', canPublish: false });
    } finally {
      this._loading = false;
      this.setData({ loading: false });
      wx.stopPullDownRefresh();
    }
  },

  goAccount() {
    wx.switchTab({ url: '/pages/account/account' });
  },

  onDateChange(event) {
    this.setData({ mealDate: event.detail.value, 'errors.mealTime': '', formError: '' });
  },

  onTimeChange(event) {
    this.setData({ mealTime: event.detail.value, 'errors.mealTime': '', formError: '' });
  },

  onCanteenChange(event) {
    this.setData({ canteenIndex: Number(event.detail.value), 'errors.canteenId': '', formError: '' });
  },

  onWindowInput(event) {
    this.setData({ windowName: event.detail.value, 'errors.windowName': '', formError: '' });
  },

  onRemarkInput(event) {
    this.setData({ remark: event.detail.value, 'errors.remark': '', formError: '' });
  },

  changeCount(event) {
    const next = this.data.maxCount + Number(event.currentTarget.dataset.delta);
    if (next < 2 || next > 6) return;
    this.setData({ maxCount: next, 'errors.maxCount': '', formError: '' });
  },

  selectPayType(event) {
    this.setData({ payType: event.currentTarget.dataset.value, 'errors.payType': '', formError: '' });
  },

  validate() {
    const { mealDate, mealTime, canteens, canteenIndex, windowName, maxCount, payType, remark } = this.data;
    const errors = {};
    const meal = mealDate && mealTime ? localDateTime(mealDate, mealTime) : null;
    if (!mealDate || !mealTime) errors.mealTime = '请选择完整的约饭日期和时间';
    else if (!meal || meal <= new Date()) errors.mealTime = '约饭时间必须晚于当前时间';
    if (!canteens[canteenIndex]) errors.canteenId = '请选择食堂';
    if (Array.from(windowName.trim()).length > 32) errors.windowName = '窗口名称最多 32 个字';
    if (!Number.isInteger(maxCount) || maxCount < 2 || maxCount > 6) errors.maxCount = '人数上限只能设置为 2～6 人，且包含发起人';
    if (!payType) errors.payType = '请选择付款方式';
    if (Array.from(remark).length > 255) errors.remark = '备注不能超过 255 个字';
    this.setData({ errors, formError: Object.keys(errors).length ? '还有信息需要完善，请检查标出的字段' : '' });
    return Object.keys(errors).length ? null : { meal, canteen: canteens[canteenIndex] };
  },

  async submit() {
    if (this.data.submitting || this._loading) return;
    if (!this.data.canPublish) {
      this.setData({ formError: '当前账户暂不能发布饭局，请先检查登录、校园认证和账户状态' });
      return;
    }
    const valid = this.validate();
    if (!valid) return;
    this.setData({ submitting: true, formError: '' });
    try {
      const party = await api.createParty({
        mealTime: valid.meal.toISOString(),
        canteenId: valid.canteen.id,
        windowName: this.data.windowName.trim(),
        maxCount: this.data.maxCount,
        payType: this.data.payType,
        remark: this.data.remark.trim(),
      });
      wx.showToast({ title: '发布成功', icon: 'success', duration: 900 });
      this._navigationTimer = setTimeout(() => {
        wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(party.id)}` });
      }, 650);
    } catch (error) {
      this.setData({
        errors: { ...this.data.errors, ...(error.fieldErrors || {}) },
        formError: error.message || '发布失败，请稍后重试',
      });
    } finally {
      this.setData({ submitting: false });
    }
  },

  onUnload() {
    if (this._navigationTimer) clearTimeout(this._navigationTimer);
  },
});
