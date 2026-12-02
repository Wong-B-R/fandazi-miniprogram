const api = require('../../utils/chen/api.js');
const { decorateParty, asDate } = require('../../utils/chen/format.js');

function emptyList() {
  return { list: [], page: 0, total: 0, hasMore: false, loading: false, error: '', initialized: false };
}

Page({
  data: {
    activeTab: 'created',
    currentOnly: false,
    created: emptyList(),
    joined: emptyList(),
    operatingId: '',
  },

  onShow() {
    this.loadTab(this.data.activeTab, true);
  },

  onPullDownRefresh() {
    this.loadTab(this.data.activeTab, true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    const tab = this.data.activeTab;
    if (this.data[tab].hasMore && !this.data[tab].loading) this.loadTab(tab, false);
  },

  async loadTab(tab, reset = false) {
    this._loadingTabs = this._loadingTabs || {};
    if (this._loadingTabs[tab]) return;
    const previous = this.data[tab];
    if (!reset && !previous.hasMore && previous.initialized) return;
    this._loadingTabs[tab] = true;
    const page = reset ? 1 : previous.page + 1;
    this.setData({ [tab]: { ...previous, loading: true, error: '' } });
    try {
      const result = await api.listMyParties({ tab, page, pageSize: 4, currentOnly: tab === 'joined' && this.data.currentOnly });
      const incoming = result.list.map(decorateParty);
      const merged = reset ? incoming : [...previous.list, ...incoming];
      const unique = [...new Map(merged.map((item) => [String(item.id), item])).values()];
      this.setData({
        [tab]: {
          list: unique,
          page: result.page,
          total: result.total,
          hasMore: result.hasMore,
          loading: false,
          error: '',
          initialized: true,
        },
      });
    } catch (error) {
      this.setData({ [tab]: { ...this.data[tab], loading: false, error: error.message || '加载失败，请重试', initialized: true } });
    } finally {
      this._loadingTabs[tab] = false;
    }
  },

  switchTab(event) {
    const tab = event.currentTarget.dataset.tab;
    if (tab === this.data.activeTab) return;
    this.setData({ activeTab: tab });
    this.loadTab(tab, true);
  },

  onCurrentOnlyChange(event) {
    this.setData({ currentOnly: event.detail.value });
    this.loadTab('joined', true);
  },

  retryCurrent() {
    this.loadTab(this.data.activeTab, true);
  },

  goCreate() {
    wx.switchTab({ url: '/pages/create/create' });
  },

  openDetail(event) {
    wx.navigateTo({ url: `/pages/detail/detail?id=${encodeURIComponent(event.detail.id)}` });
  },

  findParty(id) {
    return [...this.data.created.list, ...this.data.joined.list].find((item) => String(item.id) === String(id));
  },

  confirm(title, content) {
    return new Promise((resolve) => {
      wx.showModal({
        title,
        content,
        confirmColor: '#BC5145',
        success: (result) => resolve(result.confirm),
        fail: () => resolve(false),
      });
    });
  },

  async requestExit(event) {
    const id = event.detail.id;
    if (this.data.operatingId) return;
    const party = this.findParty(id);
    if (!party) return;
    const mealTime = asDate(party.mealTime);
    const late = mealTime && mealTime - Date.now() < 3600000;
    const content = late
      ? '距开饭不足 1 小时，退出后将记录一次迟退行为，不直接扣除信用分。确定退出吗？'
      : '距开饭至少 1 小时，本次退出不扣除信用分。确定退出吗？';
    if (!(await this.confirm('确认退出饭局？', content))) return;
    this.setData({ operatingId: String(id) });
    try {
      const result = await api.exitParty(id);
      wx.showToast({ title: result && result.lateExitRecorded ? '已退出，并记录迟退' : '已退出饭局', icon: 'none', duration: 2200 });
      await this.loadTab('joined', true);
    } catch (error) {
      wx.showToast({ title: error.message || '退出失败，请重试', icon: 'none', duration: 2500 });
      await this.loadTab('joined', true);
    } finally {
      this.setData({ operatingId: '' });
    }
  },

  async requestCancel(event) {
    const id = event.detail.id;
    if (this.data.operatingId) return;
    const party = this.findParty(id);
    if (!party) return;
    const content = `取消后其他成员将看到“已取消”状态，且不能再加入。该饭局会保留在历史记录中。${party.memberCount > 1 ? `当前已有 ${party.memberCount} 人。` : ''}`;
    if (!(await this.confirm('确认取消这场饭局？', content))) return;
    this.setData({ operatingId: String(id) });
    try {
      await api.cancelParty(id);
      wx.showToast({ title: '饭局已取消', icon: 'success' });
      await this.loadTab('created', true);
    } catch (error) {
      wx.showToast({ title: error.message || '取消失败，请重试', icon: 'none', duration: 2500 });
      await this.loadTab('created', true);
    } finally {
      this.setData({ operatingId: '' });
    }
  },
});
