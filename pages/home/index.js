const store = require('../../shared/store')
const view = require('../../shared/view')

Page({
  data: { dishes: [], nextMeal: null },
  onShow() {
    require('../../shared/api').syncCatalog(()=>this.refresh())
  },
  refresh() {
    const state = store.read()
    const meal = state.meals.filter(m => store.status(m) === 'open').sort((a, b) => a.startsAt - b.startsAt)[0]
    this.setData({ dishes: state.dishes.slice(0, 3).map(d => view.dishView(state, d)), nextMeal: meal ? view.mealView(state, meal) : null })
  },
  openMenu() { view.flow('menu') },
  openSquare() { view.tab('square') },
  openDish(e) { view.flow('dish', { id: e.currentTarget.dataset.id }) }
})
