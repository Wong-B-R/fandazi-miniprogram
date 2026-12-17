const api = require('./api')
const { call, list, picture } = api
const MEAL_DURATION = 75 * 60000
const member = (m, user) => user && m.members.find(x => x.userId === user.id)
const chatClosed = m => m.cancelled || Date.now() >= m.startsAt + MEAL_DURATION + 86400000
const visible = (s,m) => s.chat[m.id] || []
const unread = (s,m) => m.unread || 0
const status = m => m.cancelled ? 'cancelled' : m.finished || Date.now() >= m.startsAt + MEAL_DURATION ? 'ended'
  : Date.now() >= m.startsAt ? 'running' : m.members.length >= m.capacity ? 'full' : 'open'
const scheduleConflict = (s, at) => s.meals.find(m => member(m,s.profile) && !m.cancelled && !m.finished && Math.abs(m.startsAt-at)<MEAL_DURATION)
function empty() {
  return {profile:null, halls:[], windows:[], facilities:[], meals:[], checkins:[], reminders:[], notifications:[], dishes:[], reviews:[], chat:{}}
}
let state = empty()
let generation = 0
let queue = Promise.resolve()
const read = () => state
const path = id => '/parties/' + id
function signOut() {
  generation++
  api.session('')
  api.clear()
  state = empty()
}
function meal(s,d,leftAt) {
  const id = d.partyId
  const rice = d.sign && d.sign.foodCode === 'RICE'
  const sign = d.sign && d.sign.active ? {no:d.sign.no,art:rice?'rice':'leg',name:rice?'米饭小队':'鸡腿小队'} : null
  const members = d.members.map(x => {
    if (x.arrivedAt || x.departedAt) s.checkins.push({mealId:id,userId:x.userId,action:x.arrivedAt?'arrived':'going'})
    return {...x,name:x.nickname || '同学',windowId:x.selectedStallId,joinedAt:Date.parse(x.joinedAt)}
  })
  const viewer = d.viewer || {}
  if (viewer.reminderMinutes != null) s.reminders.push({mealId:id,userId:s.profile.id,minutes:viewer.reminderMinutes})
  const pin = d.pin && {id:d.pin.messageSeq,messageId:d.pin.messageSeq,point:d.pin.point,
    name:d.pin.authorName,text:d.pin.point.label,time:Date.parse(d.pin.pinnedAt)}
  return {id,name:d.title,hostId:d.owner.userId,hostName:d.owner.nickname,hallId:d.canteenId,
    startsAt:Date.parse(d.mealTime),notes:d.remark || '',capacity:d.capacity,members,sign,pin,
    point:d.point && {...d.point,floor:d.point.floorLabel},spot:d.point ? d.point.label : '',
    cancelled:d.status==='CANCELLED',finished:d.status==='FINISHED',
    exits:leftAt?[{userId:s.profile.id,at:Date.parse(leftAt),late:Date.parse(d.mealTime)-Date.parse(leftAt)<3600000}]:[],
    windowIds:d.windows.map(w=>w.stallId),chatLastSeq:d.chatLastSeq,viewer,unread:viewer.unreadCount || 0}
}
async function chat(m) {
  const out = []
  let cursor = ''
  do {
    const data = await call(path(m.id)+'/messages'+cursor)
    out.push(...data.list.map(r=>({id:r.seq,seq:Number(r.seq),userId:r.senderId,name:r.senderNickname || '同学',
      time:Date.parse(r.sentAt),text:r.content,point:r.location,phraseCode:r.phraseCode})))
    cursor = data.hasMore && data.nextBeforeSeq ? '?beforeSeq='+data.nextBeforeSeq : ''
  } while (cursor)
  return out.sort((a,b)=>a.seq-b.seq)
}
async function review(r,uid) {
  return {id:r.id,dishId:r.dish_id,dishName:r.name,userId:r.mine?uid:'',author:r.nickname || '同学',stars:r.stars,
    text:r.content,createdAt:Date.parse(r.created_at),photos:(await Promise.all(r.photos.map(picture))).filter(Boolean),
    audit:({pending:'待审核',approved:'已通过',hidden:'已隐藏',rejected:'已驳回'})[r.state]}
}
async function load(screen,id,version) {
  const s = empty()
  if (!api.loggedIn()) return
  const [p,menu,square,joined,notices] = await Promise.all([
    call('/me/profile'),call('/food/menu'),list('/parties?sort=newest'),list('/me/parties/joined'),list('/me/notifications')
  ])
  const v = p.verification || {}
  s.profile = {id:p.userId,name:p.nickname || '同学',credit:p.creditScore,
    campus:{state:p.verifyStatus.toLowerCase(),school:v.schoolName || '深圳大学',kind:v.documentType==='CAMPUS_CARD'?'校园卡':'学生证'}}
  s.halls = menu.halls
  s.windows = menu.windows.map(w=>({id:w.id,hallId:w.canteen_id,name:w.name,floor:w.floor_label}))
  for (const hall of s.halls) {
    const data = await call('/canteens/'+hall.id+'/facilities')
    s.facilities.push(...data.list.map(f=>({id:f.facilityId,hallId:hall.id,name:f.name,floor:f.floorLabel})))
    hall.photo = await picture(hall.cover)
  }
  s.dishes = await Promise.all(menu.dishes.map(async d=>({...d,windowId:d.stall_id,photo:await picture(d.photo)})))
  const ids = [...new Set(square.concat(joined).map(m=>m.partyId))]
  if (id && ['chat','detail','gather','reminder'].includes(screen) && !ids.includes(id)) ids.push(id)
  for (const partyId of ids) {
    const past = joined.find(x=>x.partyId===partyId)
    const m = meal(s,await call(path(partyId)),past && past.leftAt)
    m.createdAt = ids.length - s.meals.length
    m.listed = square.some(x=>x.partyId===partyId)
    s.meals.push(m)
    if (member(m,s.profile) && !chatClosed(m) && (screen==='messages' || screen==='chat' && id===partyId)) s.chat[partyId]=await chat(m)
  }
  const events = {MEMBER_JOINED:'join',MEMBER_LEFT:'detail',PARTY_CANCELLED:'cancel',MEAL_REMINDER:'reminder',CERT_RESULT:'cert'}
  s.notifications = notices.map(n=>({...n,id:n.notificationId,kind:events[n.type],read:!!n.readAt,
    mealId:n.partyId,ownerId:p.userId,time:Date.parse(n.createdAt)}))
  if (screen==='dish' && id) s.reviews=await Promise.all((await call('/food/dishes/'+id)).reviews.map(r=>review(r,p.userId)))
  if (screen==='my-reviews') s.reviews=await Promise.all((await call('/food/reviews/mine')).map(r=>review(r,p.userId)))
  if (version===generation) state=s
}
async function refreshParty(screen,id,version) {
  const old=state.meals.find(m=>m.id===id)
  if(!old) return load(screen,id,version)
  const d=await call(path(id))
  const s={...state,chat:{...state.chat},checkins:state.checkins.filter(r=>r.mealId!==id),
    reminders:state.reminders.filter(r=>r.mealId!==id)}
  const m=meal(s,d,old.exits[0] && old.exits[0].at)
  m.exits=old.exits
  m.listed=old.listed
  m.createdAt=old.createdAt
  s.meals=s.meals.map(x=>x.id===id?m:x)
  if(!member(m,s.profile) || chatClosed(m)) delete s.chat[id]
  else if(screen==='chat' && (old.chatLastSeq!==m.chatLastSeq || !s.chat[id] ||
    old.viewer.membershipVersion!==m.viewer.membershipVersion)) s.chat[id]=await chat(m)
  if(version===generation) state=s
}
function sync(screen,id,poll=false) {
  const version=generation
  const refresh=poll && ['detail','gather','chat'].includes(screen)?refreshParty:load
  const task=queue.then(()=>version===generation && refresh(screen,id,version))
  queue=task.catch(()=>{if (!api.loggedIn()) state=empty()})
  return task
}
const actions = require('./actions')
async function attachWindow(id,stallId) {
  const m = state.meals.find(x=>x.id===id)
  if (!m.windowIds.includes(stallId)) await call(path(id)+'/windows','POST',{stallId})
  return stallId
}
async function markChatRead(id,seq) {
  const m=state.meals.find(x=>x.id===id)
  await call(path(id)+'/messages/read-state','PUT',{membershipVersion:String(m.viewer.membershipVersion),readSeq:String(seq)})
  m.unread=0
}
let showing=false
async function deliverReminders() {
  if (!api.loggedIn() || showing) return
  showing=true
  try {
    const n=(await call('/me/notifications')).list.find(x=>x.type==='MEAL_REMINDER' && !x.popupHandledAt)
    if (n) {
      await new Promise(resolve=>wx.showModal({title:n.title,content:n.body,showCancel:false,complete:resolve}))
      await call('/me/notifications/'+n.notificationId+'/popup-handled','PUT')
    }
  } catch(e) { console.warn(e.message) } finally { showing=false }
}
module.exports = { ...actions, read, sync, loggedIn:api.loggedIn, signOut, member, chatClosed, visible, unread,
  status, MEAL_DURATION, scheduleConflict, attachWindow, markChatRead, deliverReminders }
