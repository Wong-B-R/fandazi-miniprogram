Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    visible: { type: Boolean, value: false },
    value: { type: Object, value: {} },
    canteens: { type: Array, value: [] },
    tastes: { type: Array, value: [] }
  },
  data: {
    draft: { time: '', canteen: '', taste: '', onlyOpen: false },
    timeOptions: [
      { key: '', label: '不限' },
      { key: 'today_lunch', label: '今天午饭' },
      { key: 'today_dinner', label: '今天晚饭' },
      { key: 'tomorrow', label: '明天' }
    ],
    canteenOptions: [],
    tasteOptions: []
  },
  lifetimes: {
    attached: function () {
      const val = this.data.value || {}
      const list = this.data.canteens || []
      const t = (this.data.tastes || []).map(function (x) {
        return { key: x === '不限' ? '' : x, label: x }
      })
      this.setData({
        draft: {
          time: val.time || '',
          canteen: val.canteen || '',
          taste: val.taste || '',
          onlyOpen: !!val.onlyOpen
        },
        canteenOptions: list,
        tasteOptions: t
      })
    }
  },
  observers: {
    visible: function (v) {
      if (!v) return
      const val = this.data.value || {}
      this.setData({
        draft: {
          time: val.time || '',
          canteen: val.canteen || '',
          taste: val.taste || '',
          onlyOpen: !!val.onlyOpen
        }
      })
    },
    canteens: function (list) {
      this.setData({ canteenOptions: list || [] })
    },
    tastes: function (list) {
      const arr = (list || []).map(function (t) {
        return { key: t === '不限' ? '' : t, label: t }
      })
      this.setData({ tasteOptions: arr })
    }
  },
  methods: {
    noop: function () {},
    onClose: function () {
      this.triggerEvent('close')
    },
    onSelect: function (e) {
      const group = e.currentTarget.dataset.group
      const key = e.currentTarget.dataset.key
      const draft = Object.assign({}, this.data.draft)
      draft[group] = draft[group] === key ? '' : key
      this.setData({ draft: draft })
    },
    onOnlyOpen: function (e) {
      const draft = Object.assign({}, this.data.draft, { onlyOpen: e.detail.value })
      this.setData({ draft: draft })
    },
    onReset: function () {
      this.setData({ draft: { time: '', canteen: '', taste: '', onlyOpen: false } })
    },
    onApply: function () {
      this.triggerEvent('apply', { value: this.data.draft })
    }
  }
})
