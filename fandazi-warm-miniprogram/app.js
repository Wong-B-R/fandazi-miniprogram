const store = require('./shared/store')

App({
  onShow() {
    store.deliverReminders()
    if (!this.reminderClock) {
      this.reminderClock = setInterval(() => store.deliverReminders(), 30000)
    }
  },
  onHide() {
    clearInterval(this.reminderClock)
    this.reminderClock = null
  }
})
