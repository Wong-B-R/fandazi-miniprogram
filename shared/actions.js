const api = require('./api')
const { call, upload } = api
const base = id => '/parties/'+id
function point(p) {
  if (!p) throw Error('请选择集合点')
  const dir = {'左侧':'LEFT','正前方':'FRONT','右侧':'RIGHT','对面':'OPPOSITE'}
  const dist = {'旁边':'NEAR','5 米':'M5','10 米':'M10','15 米':'M15','20 米':'M20','不确定':'UNKNOWN'}
  const tag = {'靠窗':'WINDOW','靠墙':'WALL','靠过道':'AISLE','长桌':'LONG_TABLE','四人桌':'FOUR_TABLE','六人桌':'SIX_TABLE'}
  return {floorLabel:p.floor,anchorKind:p.kind==='公共设施'?'FACILITY':'STALL',anchorId:p.anchorId,
    directionCode:dir[p.direction] || null,distanceCode:dist[p.distance] || null,tags:p.tags.map(t=>tag[t])}
}
const uid = () => Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)
async function createMeal(f) {
  const d = await call('/parties','POST',{title:f.name.trim(),mealTime:f.date+'T'+f.time+':00+08:00',
    capacity:f.capacity,canteenId:f.hallId,stallId:f.windowId,signFoodCode:f.hallId==='102'?'RICE':'LEG',
    remark:f.notes,point:point(f.point)})
  return {id:d.partyId}
}
async function sendMessage(id,code,value) {
  const body = code==='LOCATION'?{messageKind:'LOCATION',location:point(value)}
    : code==='G1_5'?{messageKind:'LATE',lateMinutes:value}
    : {messageKind:'QUICK',phraseCode:code,phraseVersion:1}
  return call(base(id)+'/messages','POST',{...body,clientMsgId:uid()})
}
async function login(phone,code,devId) {
  const r = devId ? await call('/dev/token?userId='+devId) : await call('/auth/phone/login','POST',{phone,code})
  api.session(r.token)
}
async function sendCode(phone) {
  const r=await call('/auth/phone/code','POST',{phone})
  return {resendAt:Date.parse(r.resendAt)}
}
async function certify(kind,file) {
  const documentObjectKey=await upload(file,'CARD')
  return call('/me/campus-verification','POST',{schoolName:'深圳大学',documentObjectKey,
    documentType:kind==='校园卡'?'CAMPUS_CARD':'STUDENT_ID'})
}
async function addReview(f,draft) {
  const key=JSON.stringify(f)
  if (draft.key!==key) {
    const photos=await Promise.all(f.photos.map(x=>upload(x,'REVIEW')))
    Object.assign(draft,{key,photos,requestId:uid()})
  }
  await call('/food/review','POST',{dishId:f.dishId,partyId:f.mealId || null,stars:f.stars,text:f.text,
    photos:draft.photos,requestId:draft.requestId})
  return f.dishId
}
module.exports = {
  login, sendCode, certify, addReview, createMeal, sendMessage,
  join:(id,stallId)=>call(base(id)+'/members','POST',{stallId}),
  selectWindow:(id,stallId)=>call(base(id)+'/members/me/window','PUT',{stallId}),
  leave:id=>call(base(id)+'/members/me','DELETE'),
  cancel:id=>call(base(id)+'/cancel','POST'),
  pinSeat:(id,messageSeq)=>call(base(id)+'/seat-pin','PUT',{messageSeq}),
  checkIn:(id,value)=>sendMessage(id,value==='going'?'G0_0':'G0_1'),
  setReminder:(id,minutes)=>call(base(id)+'/reminder','PUT',{minutes}),
  markRead:id=>call('/me/notifications/'+id+'/read','PUT')
}
