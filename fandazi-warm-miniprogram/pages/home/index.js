const food = require('../../shared/food')
const store = require('../../shared/store')
const view = require('../../shared/view')

Page({
  data: { dishes: [], nextMeal: null },
  onShow() {
    const state = store.read()
    const meal = state.meals.filter(m => store.status(m) === 'open').sort((a, b) => a.startsAt - b.startsAt)[0]
    this.setData({ dishes: [], nextMeal: meal ? view.mealView(state, meal) : null })
    food.menu().then(menu => this.setData({ dishes: menu.dishes.slice(0,3).map(d => view.dishView(menu,d)) })).catch(view.error)
  },
  openMenu() { view.flow('menu') },
  openSquare() { view.tab('square') },
  openDish(e) { view.flow('dish', { id: e.currentTarget.dataset.id }) }
})
