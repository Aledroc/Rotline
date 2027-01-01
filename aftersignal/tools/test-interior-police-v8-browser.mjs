import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors,traversable} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {commonsMetrics} from '../tests/police-commons-metrics.ts'
import {local,world as project,mid} from '../interiors/geometry.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
import {readyActor} from '../inventory/state.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Actual canonical bundled mapped OSM (not a synthetic floor/fixture).
const region='osm-47.231,9.546~map',scene=sceneWithInteriors(buildScene(region),8),prior=sceneWithInteriors(scene,7),plan=scene.plans.get('osm/way/978469681@0/0/0'),old=floorOf(prior,prior.plans.get(plan.id)),f=floorOf(scene,plan)
assert.equal(scene.interiorVersion,8);assert.ok(f&&!f.legacyFallback);assert.equal(floorCoverage(f).unreachable,0);assert.ok(commonsMetrics(f).wideCore<commonsMetrics(old).wideCore*.35)
const point=q=>project(f.frame,q,f.level),zone=p=>zoneAt(f,p),distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const cases=[{name:'north-waiting',q:{x:13.25,y:34},kind:'waiting'}, {name:'right-staff',q:{x:33.125,y:22.625},kind:'staff'}, {name:'shop-briefing',q:{x:17.75,y:15.5},kind:'briefing'}, {name:'entrance-window',q:{x:7.524047116212979,y:17.09918331317174},kind:'intake',window:true}, {name:'office-window',q:{x:16.49331409861116,y:46.747322359297435},kind:'office',window:true}]
for(const c of cases){c.at=point(c.q);assert.equal(zoneAt(old,c.at).kind,'hall');assert.equal(zone(c.at).kind,c.kind);assert.ok(pass(old,c.q,c.q)&&pass(f,c.q,c.q),c.name)}
const route=(a,b)=>{const path=interiorPath(f,a,b);assert.ok(path,JSON.stringify({a,b}));return path.slice(1)}
function doorOf(z){const door=f.walls.find(v=>v.id===z.door),goals=f.goals.filter(g=>g.id.startsWith(door.id+'/'));assert.equal(goals.length,2);const inside=goals.find(g=>zone(point(g.local)).id===z.id),outside=goals.find(g=>g!==inside);assert.ok(inside&&outside);return {door,inside:point(inside.local),outside:point(outside.local)}}
const world=district(region,scene),before=district(region,prior);world.mobs=[];before.mobs=[]
const ids=Array.from({length:6},()=>randomUUID()),oldIds=Array.from({length:5},()=>randomUUID())
function actor(w,id,i,spot){const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,spot);readyActor(w,id);assert.ok(clear(w,p),JSON.stringify({i,spot}));return p}
for(const [i,c] of cases.entries())actor(before,oldIds[i],i,c.at)
function nearHall(target){const q=local(f.frame,target),spots=[];for(let r of [2.4,3.2,4,5])for(let n=0;n<16;n++){const p=point({x:q.x+Math.cos(n*Math.PI/8)*r,y:q.y+Math.sin(n*Math.PI/8)*r});if(zone(p).kind==='hall'&&clear(world,p)&&traversable(scene,world,p,target,'walk'))spots.push(p)}assert.ok(spots.length,'actual native open path to '+zone(target).kind);return spots[0]}
const starts=[nearHall(cases[0].at),nearHall(cases[1].at),doorOf(zone(cases[2].at)).outside,nearHall(cases[3].at)]
const keyFixture=f.fixtures.find(v=>v.grants?.endsWith('/shift')),keyRoom=doorOf(f.zones.find(z=>z.id===keyFixture.room)),vault=doorOf(f.zones.find(z=>z.kind==='vault')),box=f.fixtures.find(v=>v.kind==='lockbox'),shelf=f.fixtures.find(v=>v.kind==='shelf'&&f.zones.some(z=>z.id===v.room&&z.kind==='groceries'));assert.ok(keyFixture&&box&&shelf);assert.equal(vault.door.key,keyFixture.grants);assert.equal(box.key,keyFixture.grants)
for(const [i,spot] of [...starts,keyFixture.stand,shelf.stand].entries())actor(world,ids[i],i,spot)
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.16){const k=v.page.keyboard;for(let n=0;n<185;n++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return
 const score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),at=local(f.frame,v.me),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),next=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return pass(f,at,local(f.frame,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10}))})??ranked[0],tick=v.world.t
 for(const key of next.keys)await k.down(key);try{await v.page.waitForTimeout(60);await v.wait((_,w)=>w.t>tick,'one actual walking tick',1200)}finally{for(const key of next.keys.slice().reverse())await k.up(key)}await v.page.waitForTimeout(70)
 }assert.fail('native police route blocked '+JSON.stringify({target,at:{x:v.me.x,y:v.me.y},zone:zone(v.me).kind,focus:await v.page.evaluate(()=>document.activeElement?.tagName)}))}
async function walk(v,points){await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await v.page.keyboard.down('c');try{for(const p of points)await steer(v,p)}finally{await v.page.keyboard.up('c')}}
async function choose(v,id,op,condition){await v.page.bringToFront();const actions=await v.hold(),index=await actions.evaluateAll((buttons,{id,op})=>buttons.findIndex(b=>{const [subject,kind]=JSON.parse(b.dataset.choice);return subject===id&&kind===op&&b.getAttribute('aria-disabled')==='false'}),{id,op});assert.ok(index>=0,await v.page.locator('#actions').textContent());await actions.nth(index).click();await v.wait((_,w)=>condition(w.geo.changes[id]),'actual '+op+' '+id,12000);await v.page.keyboard.press('Escape');await v.page.locator('#actions').waitFor({state:'hidden'});await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())}
async function cross(v,doors,inward,op='open'){const {door,inside,outside}=doors;await choose(v,door.id,op,s=>s?.open);await walk(v,[mid(door),inward?inside:outside]);assert.ok(distance(v.me,inward?inside:outside)<.18);}
async function search(v,fixture,read){await v.page.bringToFront();await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="1"]').click();const search=v.page.locator('[data-search="'+fixture.id+'"]').filter({hasText:'Осмотреть'}).first();await search.waitFor();await search.click();await v.wait(()=>{const s=read().store,rs=s.searched[fixture.id];return !!rs?.length&&rs.some(id=>s.roots[id].opened)&&v.inventory?.roots?.some(r=>rs.includes(r.id)&&r.opened)},'native nearby container search '+fixture.kind,14000);const s=read().store;return s.searched[fixture.id].flatMap(id=>s.roots[id].contents)}
async function shot(v,name,close=false){await v.page.bringToFront();await v.page.mouse.move(900,600);await v.page.mouse.wheel(0,close?200:-100);await v.page.waitForTimeout(180);await v.shot(name)}

await playtest({world:before,production:true,port:5442,viewport:{width:1600,height:900}},async({open})=>{
 for(const [i,c] of cases.entries()){
  const v=await open('v7-'+c.name,oldIds[i]);await v.wait((p,w)=>w.geo.interiors===7&&distance(p,c.at)<.19,'actual matching V7 old hall '+c.name);assert.equal(zoneAt(old,v.me).kind,'hall');await shot(v,'v7-before-'+c.name,!!c.window);await v.page.goto('about:blank')
 }
})
await playtest({world,production:true,port:5443,viewport:{width:1600,height:900}},async({open,read,restart})=>{
 const achieved=[]
 for(let i=0;i<4;i++){const c=cases[i],v=await open('v8-'+c.name,ids[i]);await v.wait((p,w)=>w.geo.interiors===8&&distance(p,starts[i])<.2,'actual V8 approach '+c.name);assert.equal(v.tiles.interiorVersion,8)
  if(i===2)await cross(v,doorOf(zone(c.at)),true)
  await walk(v,route(v.me,c.at));assert.equal(zone(v.me).kind,c.kind);assert.ok(distance(v.me,c.at)<.18);achieved.push({name:c.name,role:c.kind,error:distance(v.me,c.at)});await shot(v,'v8-after-'+c.name,!!c.window);await v.page.goto('about:blank')
 }
 const c=await open('v8-actual-office-key',ids[4]);await c.wait(p=>distance(p,keyFixture.stand)<.2,'actual relocated office key desk');const deskItems=await search(c,keyFixture,read),key=deskItems.find(id=>read().store.items[id]?.keyOwner===keyFixture.grants);assert.ok(key,'actual map-generated shift key');await c.page.locator('#kit [data-id="'+key+'"]').click();await c.page.locator('#kitUse:enabled').waitFor();await c.page.locator('#kitUse').click();await c.wait(()=>rootOf(read().store,read().store.items[key]).owner===ids[4]&&c.me.accessKeys.includes(keyFixture.grants),'same physical shift key retrieved');await c.page.keyboard.press('Escape')
 const win=cases[4];await walk(c,route(c.me,win.at));assert.equal(zone(c.me).kind,win.kind);assert.ok(distance(c.me,win.at)<.18);achieved.push({name:win.name,role:win.kind,error:distance(c.me,win.at)});await shot(c,'v8-after-office-window',true)
 // Same actual camera/pose plus an opposing view of the existing window.
 await c.page.keyboard.press('x');await c.page.waitForTimeout(300);await c.shot('v8-office-window-opposite');for(let i=0;i<3;i++)await c.page.keyboard.press('x');await c.page.waitForTimeout(150)
 await walk(c,route(c.me,keyRoom.inside));await cross(c,keyRoom,false);await walk(c,route(c.me,vault.outside));assert.ok(!c.world.geo.changes[vault.door.id]?.unlocked);await cross(c,vault,true,'unlock');assert.equal(zone(c.me).kind,'vault');await walk(c,route(c.me,box.stand));await choose(c,box.id,'unlock',s=>s?.unlocked);const supplies=await search(c,box,read);await c.shot('v8-protected-stock');await c.page.keyboard.press('Escape')
 const s=await open('v8-actual-tenant',ids[5]);await s.wait(p=>distance(p,shelf.stand)<.2&&zone(p).kind==='groceries','actual original tenant display');const stock=await search(s,shelf,read);assert.ok(read().store.searched[shelf.id].every(id=>read().store.roots[id].profile==='pantry'));await s.shot('v8-actual-tenant-stock');const saved=read();assert.ok(verify(saved.store));assert.equal(rootOf(saved.store,saved.store.items[key]).owner,ids[4]);assert.equal(saved.geo.changes[vault.door.id].unlocked,true);assert.equal(saved.geo.changes[box.id].unlocked,true)
 await Promise.all([c,s].map(v=>v.page.goto('about:blank')));await restart();const e=await open('v8-actual-restored',ids[4]);await e.wait((p,w)=>w.geo.interiors===8&&zone(p).kind==='vault'&&w.geo.changes[vault.door.id]?.unlocked&&w.geo.changes[box.id]?.unlocked,'actual V8 vault restart');const restored=read();assert.equal(rootOf(restored.store,restored.store.items[key]).owner,ids[4]);assert.deepEqual(restored.store.searched[shelf.id],saved.store.searched[shelf.id]);assert.deepEqual(restored.store.searched[box.id],saved.store.searched[box.id]);assert.ok(verify(restored.store))
 console.log('ROTLINE_ACTUAL_POLICE_V8_BROWSER '+JSON.stringify({geometry:plan.id,compareSamePhysicalPoints:cases.length,achieved,actualTenantShelf:shelf.id,shopStock:stock.length,actualShiftKey:key,actualVault:vault.door.id,actualProtectedStock:supplies.length,actualRestart:true,actualWindowRoom:true}))
})
