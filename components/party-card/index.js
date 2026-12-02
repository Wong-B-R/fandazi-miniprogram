Component({
  properties: {
    party: { type: Object, value: {} },
    tab: { type: String, value: 'created' },
    busy: { type: Boolean, value: false },
  },
  methods: {
    openDetail() {
      this.triggerEvent('detail', { id: this.data.party.id });
    },
    exitParty() {
      this.triggerEvent('exit', { id: this.data.party.id });
    },
    cancelParty() {
      this.triggerEvent('cancel', { id: this.data.party.id });
    },
  },
});
