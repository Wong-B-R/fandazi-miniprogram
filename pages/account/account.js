const api = require('../../utils/chen/api.js');

Page({
  data: {
    loading: true,
    error: '',
    session: null,
    profile: null,
    isMock: true,
    loginText: '未登录',
    verifyText: '未认证',
    accountText: '状态未知',
    canUseApp: false,
    creditScore: null,
    violationCount: 0,
    tasteTags: [],
  },

  onShow() {
    this.loadAccount();
  },

  onPullDownRefresh() {
    this.loadAccount();
  },

  async loadAccount() {
    if (this._loading) return;
    this._loading = true;
    this.setData({ loading: true, error: '' });
    try {
      const [session, profile] = await Promise.all([api.getSession(), api.getProfile()]);
      const loginText = session.loggedIn ? '已登录' : '未登录';
      const verifyText = session.verified ? '已通过校园认证' : '未完成校园认证';
      const accountMap = { NORMAL: '账户正常', BANNED: '账户已封禁', RESTRICTED: '账户受限' };
      const accountText = accountMap[session.accountStatus] || '账户状态异常';
      this.setData({
        session,
        profile,
        isMock: api.isMockMode(),
        loginText,
        verifyText,
        accountText,
        canUseApp: Boolean(session.loggedIn && session.verified && session.accountStatus === 'NORMAL' && session.profileCompleted !== false),
        creditScore: profile && Number.isFinite(Number(profile.creditScore)) ? Number(profile.creditScore) : null,
        violationCount: profile && Array.isArray(profile.violationRecords) ? profile.violationRecords.length : 0,
        tasteTags: profile && Array.isArray(profile.tasteTags) ? profile.tasteTags : [],
      });
    } catch (error) {
      this.setData({ error: error.message || '账户信息加载失败，请重试' });
    } finally {
      this._loading = false;
      this.setData({ loading: false });
      wx.stopPullDownRefresh();
    }
  },

  resetPreview() {
    wx.showModal({
      title: '重置演示数据',
      content: '清除本合并预览的发布、加入、退出和取消操作，恢复两份附件的演示场景。',
      success: (result) => {
        if (!result.confirm) return;
        require('../../utils/chen/store.js').mockStore.reset();
        this.loadAccount();
        wx.showToast({ title: '已重置', icon: 'success' });
      },
    });
  },

  goMyParties() {
    wx.switchTab({ url: '/pages/my/my' });
  },

  goCreate() {
    wx.switchTab({ url: '/pages/create/create' });
  },
});
