const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const records = new Map();
const copy = (x) => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const calls = [];
global.wx = {
  getStorageSync: (key) => copy(records.get(key)),
  setStorageSync: (key, value) => records.set(key, copy(value)),
  removeStorageSync: (key) => records.delete(key),
  switchTab: (value) => calls.push({ type: 'switchTab', ...value }),
  navigateTo: (value) => calls.push({ type: 'navigateTo', ...value }),
  stopPullDownRefresh() {},
  showToast() {},
};
const load = (file) => require(path.join(root,file));
load('config/index.js').useMock = true;
const { mockStore: shared } = load('utils/chen/store.js');
const api = load('utils/chen/api.js');
const nativeApi = load('api/dinner.js');
const { toCardVM, toDetailVM } = load('utils/view.js');
const { derive } = load('utils/status.js');
const results=[];
async function check(name, fn) { await fn(); results.push({ name, passed: true }); }
function files(dir) { return fs.readdirSync(dir,{withFileTypes:true}).flatMap(item=>item.isDirectory()?files(path.join(dir,item.name)):[path.join(dir,item.name)]); }
function page(file) {
  let def;
  global.Page = (value) => { def=value; };
  delete require.cache[require.resolve(path.join(root,file))];
  load(file);
  const instance = { data: copy(def.data), setData(patch) { for(const [key,value] of Object.entries(patch)) { const parts=key.split('.'); let current=this.data; for(const part of parts.slice(0,-1)) current=current[part] ||= {}; current[parts[parts.length-1]]=copy(value); } } };
  for(const [key,value] of Object.entries(def)) if(typeof value==='function') instance[key]=value.bind(instance);
  return instance;
}
(async()=> {
  await check('All JavaScript syntax, JSON, registered page and local component files', async()=> {
    const all=files(root);
    for(const file of all.filter(x=>x.endsWith('.js'))) { const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'}); assert.equal(result.status,0,file+'\n'+result.stderr); }
    for(const file of all.filter(x=>x.endsWith('.json'))) JSON.parse(fs.readFileSync(file,'utf8'));
    const app=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8'));
    for(const name of app.pages) for(const ext of ['js','json','wxml','wxss']) assert(fs.existsSync(path.join(root,name+'.'+ext)),name+'.'+ext);
    for(const file of all.filter(x=>x.endsWith('.json'))) {
      const config=JSON.parse(fs.readFileSync(file,'utf8'));
      for(const component of Object.values(config.usingComponents||{})) { const p=component.startsWith('/')?path.join(root,component):path.resolve(path.dirname(file),component); for(const ext of ['js','json','wxml','wxss']) assert(fs.existsSync(p+'.'+ext),p+'.'+ext); }
    }
  });
  shared.reset();
  await check('Both original sample sets visible and every card/detail converts', async()=> {
    const list=await nativeApi.getDinners({});
    assert(list.items.some(p=>p.id==='FD1120'));
    assert(list.items.some(p=>p.id==='c1'));
    for(const party of list.items) { const card=toCardVM(party,list.now), detail=toDetailVM(party,list.now); assert(card.timeText); assert(detail.host.name); assert.equal(detail.count,party.memberIds.length); }
  });
  let created;
  await check('Publish form -> shared list -> unified detail -> my created', async()=> {
    const create=page('pages/create/create.js');
    await create.loadPage();
    assert(create.data.canPublish);
    const future=new Date(Date.now()+2*86400000);
    const date=future.getFullYear()+'-'+String(future.getMonth()+1).padStart(2,'0')+'-'+String(future.getDate()).padStart(2,'0');
    create.setData({mealDate:date,mealTime:'12:30',canteenIndex:0,windowName:'合并预览窗口',maxCount:4,payType:'AA',remark:'两个页面共享数据'});
    const count=(await shared.listAll()).length;
    await create.submit();
    create.onUnload();
    assert.equal(create.data.formError,'');
    assert.equal((await shared.listAll()).length,count+1);
    created=(await shared.listAll()).find(x=>x.stallName==='合并预览窗口');
    const fromSquare=(await nativeApi.getDinners({})).items.find(x=>x.id===created.id);
    assert(fromSquare);
    const detail=await nativeApi.getDinner(created.id);
    assert.equal(detail.dinner.hostId,'me');
    assert.equal(detail.dinner.memberIds.length,1);
    const mine=await api.listMyParties({tab:'created',pageSize:100});
    assert(mine.list.some(x=>x.id===created.id));
  });
  await check('Cancel in Chen API -> square and Mubarak detail retain cancelled snapshot', async()=> {
    await api.cancelParty(created.id);
    const detail=await nativeApi.getDinner(created.id);
    assert.equal(derive(detail.dinner,detail.now),'CANCELLED');
    assert.equal(detail.dinner.memberIds.length,1);
    assert((await nativeApi.getDinners({})).items.find(x=>x.id===created.id).cancelled);
    await assert.rejects(()=>api.cancelParty(created.id));
  });
  await check('Join on native detail -> my joined -> exit -> history -> rejoin deduplicates', async()=> {
    const before=await api.listMyParties({tab:'joined',pageSize:100});
    assert.equal(before.list.find(x=>x.id==='j3').membershipStatus,'EXITED');
    await nativeApi.joinDinner('j3');
    let mine=await api.listMyParties({tab:'joined',pageSize:100});
    assert.equal(mine.total,before.total);
    assert.equal(mine.list.find(x=>x.id==='j3').membershipStatus,'JOINED');
    const joinedDetail=await nativeApi.getDinner('j3');
    assert(joinedDetail.dinner.memberIds.includes('me'));
    await api.exitParty('j3');
    const exitedDetail=await nativeApi.getDinner('j3');
    assert(!exitedDetail.dinner.memberIds.includes('me'));
    assert.equal(exitedDetail.dinner.memberIds.length,joinedDetail.dinner.memberIds.length-1);
    mine=await api.listMyParties({tab:'joined',pageSize:100});
    assert.equal(mine.list.find(x=>x.id==='j3').membershipStatus,'EXITED');
    assert(!(await api.listMyParties({tab:'joined',pageSize:100,currentOnly:true})).list.some(x=>x.id==='j3'));
    await assert.rejects(()=>api.exitParty('j3'));
    await nativeApi.joinDinner('j3');
    assert.equal((await api.listMyParties({tab:'joined',pageSize:100})).list.filter(x=>x.id==='j3').length,1);
  });
  await check('Full, cancelled and unverified join rejected', async()=> {
    await assert.rejects(()=>nativeApi.joinDinner('FD1140'));
    await assert.rejects(()=>nativeApi.joinDinner('FD1106'));
    wx.setStorageSync('fdz_week2_combined_session_v1',{loggedIn:true,verified:false,accountStatus:'NORMAL'});
    await assert.rejects(()=>nativeApi.joinDinner('FD1150'),e=>e.status===403);
    wx.removeStorageSync('fdz_week2_combined_session_v1');
  });
  await check('Late exit -> rejoin -> exit only one violation, credit stays 100', async()=> {
    const key='fdz_week2_combined_parties_v1';
    const parties=wx.getStorageSync(key);
    parties.find(x=>x.id==='j1').mealTime=new Date(Date.now()+30*60000).toISOString();
    wx.setStorageSync(key,parties);
    const first=await api.exitParty('j1');
    assert.equal(first.lateExitRecorded,true);
    await nativeApi.joinDinner('j1');
    const second=await api.exitParty('j1');
    assert.equal(second.lateExitRecorded,false);
    const profile=await api.getProfile();
    assert.equal(profile.creditScore,100);
    assert.equal(profile.violationRecords.filter(x=>x.partyId==='j1').length,1);
  });
  await check('Native navigation and both page controllers load shared state', async()=> {
    const list=page('pages/list/list.js');
    await list.fetch(true);
    assert.equal(list.data.error,false);
    list.onCreate();
    assert.equal(calls.at(-1).url,'/pages/create/create');
    assert.equal(calls.at(-1).type,'switchTab');
    const mine=page('pages/my/my.js');
    await mine.loadTab('created',true);
    assert(mine.data.created.list.some(x=>x.id===created.id));
    await mine.loadTab('joined',true);
    assert(mine.data.joined.list.length>0);
    const detail=page('pages/detail/detail.js');
    detail.setData({id:'j3'});
    await detail.fetch(true);
    assert.equal(detail.data.error,false);
    assert.equal(detail.data.vm.ctaType,'manage');
    detail.onPrimary();
    assert.equal(calls.at(-1).url,'/pages/my/my');
    const account=page('pages/account/account.js');
    await account.loadAccount();
    assert.equal(account.data.isMock,true);
    assert.equal(account.data.error,'');
  });
  await check('Combined filters and local page append remain valid', async()=> {
    const all=await nativeApi.getDinners({canteen:'shiyan',time:'tomorrow',onlyOpen:true});
    assert(all.items.every(x=>x.canteenId==='shiyan' && x.startAt>new Date()));
    const list=page('pages/list/list.js');
    await list.fetch(true);
    const firstCount=list.data.items.length;
    assert(list.data.hasMore);
    list.onLoadMore();
    assert(list.data.items.length>firstCount);
  });
  fs.mkdirSync(path.join(root,'.test-output'),{recursive:true});
  fs.writeFileSync(path.join(root,'.test-output','logic-results.json'),JSON.stringify({scope:'Node source checks with stub wx; separate native compiler checks required',results},null,2));
  console.log(JSON.stringify({passed:results.length,results},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
