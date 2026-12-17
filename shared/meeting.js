const groups = [
  ['常用', '我出发了 我到了 马上就到 等等我 大家在哪 没找到你们 你们先吃 收到啦'],
  ['集合', '我在集合点 已经看到你们了 请展示集合牌 我正在展示集合牌 还有多久到 我可能会迟到'],
  ['排队', '正在排队 队伍有点长 马上打好饭 已经打好饭 大家各自打饭 一起排队吗'],
  ['找座', '正在找座位 找到座位了 帮我占个座 已经占好座位 这里没有空位 我们换个位置'],
  ['回应', '好的 收到 谢谢 没关系 辛苦啦 开饭啦 下次再约']
].map(([name, words], i) => ({ name, items: words.split(' ').map((text,j) => ({code: 'G'+i+'_'+j, text})) }))
const minutes = [3,5,10,15,20,30]
const directions = ['左侧','正前方','右侧','对面']
const distances = ['旁边','5 米','10 米','15 米','20 米','不确定']
const features = ['靠窗','靠墙','靠过道','长桌','四人桌','六人桌']
const types = ['餐饮窗口','公共设施']
const facilities = ['楼梯口','餐盘回收处','饮水机','入口','洗手池']
function picker(state,hallId,draft) {
  const hall = state.halls.find(h => h.id === hallId)
  const windows = state.windows.filter(w=>w.hallId===hallId && w.floor)
  const available = state.facilities.filter(x=>x.hallId===hallId)
  const floors = [...new Set([...windows,...available].map(w=>w.floor))]
  const floor = draft.floor || floors[0]
  const validTypes = types.filter((_,i)=>(i?available:windows).some(w=>w.floor===floor))
  const kind = validTypes.includes(draft.kind)?draft.kind:validTypes[0]
  const anchors = kind===types[0] ? windows.filter(w=>w.floor===floor) :
    available.filter(a=>a.floor===floor)
  const anchor = draft.anchorId ? anchors.find(a=>a.id===draft.anchorId) : anchors[0]
  const {direction='',distance='',tags=[]} = draft
  if (!hall || !anchor || !floors.includes(floor) || !types.includes(kind) ||
    (direction && !directions.includes(direction)) || (distance && !distances.includes(distance)) ||
    tags.some(t=>!features.includes(t)) || tags.filter(t=>t.endsWith('桌')).length>1) throw Error('请重新选择位置')
  const suffix = distance==='旁边' ? '旁边' : distance && distance!=='不确定' ? '约'+distance : ''
  const label = floor+' · '+anchor.name+direction+suffix
  const point = { hallId, floor, kind, anchorId:anchor.id, anchorName:anchor.name, direction,distance,tags,
    label, detail:tags.join(' · ') }
  const options = {floor:floors,kind:validTypes,anchorId:anchors,direction:directions,distance:distances,tags:features}
  const titles = ['所在楼层','参照物','', '面向'+anchor.name+'，你在哪一侧？','距离','座位特征']
  const rows = Object.keys(options).map((key,i)=>({key,title:titles[i], choices:options[key].map(v=>({
    value:v.id||v,text:v.name||v,active:key==='tags'?tags.includes(v):point[key]===(v.id||v)
  }))}))
  return {point,rows,hall:hall.name}
}
function allocate(state,meal) {
  const used = new Set(state.meals.filter(m=>m.hallId===meal.hallId && !m.cancelled && Date.now()<m.startsAt+4500000 && m.sign).map(m=>m.sign.no))
  const start = meal.id==='lunch'?26:meal.id==='weekend'?138:Math.floor(Math.random()*1000)
  for(let i=0;i<1000;i++){
    const no=('00'+((start+i)%1000)).slice(-3)
    if(!used.has(no)) {
      const rice=meal.hallId==='xinyuan'
      return {no,name:rice?'米饭小队':'鸡腿小队',art:rice?'rice':'leg'}
    }
  }
  throw Error('本食堂集合牌已用完')
}
module.exports={groups,minutes,picker,allocate}
