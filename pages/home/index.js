const store = require('../../shared/store')
const view = require('../../shared/view')

Page({
  data: { dishes: [], nextMeal: null },
  async onShow() {
    if(!store.loggedIn()) return view.flow('login',{},true)
    try { await store.sync() } catch(e) { view.error(e); return }

    const state = store.read()
    const meal = state.meals.filter(m => store.status(m) === 'open').sort((a, b) => a.startsAt - b.startsAt)[0]
    this.setData({ dishes: state.dishes.slice(0, 3).map(d => view.dishView(state, d)), nextMeal: meal ? view.mealView(state, meal) : null })
  },
  openMenu() { view.flow('menu') },
  openSquare() { view.tab('square') },
  openDish(e) { view.flow('dish', { id: e.currentTarget.dataset.id }) }
})
