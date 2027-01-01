import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors,traversable} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local,world as project,mid} from '../interiors/geometry.ts'
import {pass,interiorPath} from '../interiors/navigation.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {roomOptions} from '../interiors/actions.ts'
import {readyActor} from '../inventory/state.ts'
import {personal,bodySlot,updateCarry} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const scene=sceneWithInteriors(buildScene(OSM[0].map.id),6),prior=sceneWithInteriors(scene,5),world=district(scene.map.header.id,scene);world.mobs=[];assert.equal(world.geo.interiors,6)
const ids=[...Array(4)].map(()=>randomUUID())
const floor=(s,k)=>floorOf(s,s.plans.get('osm/way/298497551@'+k+'/0/0'))
const old=[0,1,2,3].map(k=>floor(prior,k)),now=[0,1,2,3].map(k=>floor(scene,k))
assert.ok(now.every(f=>f&&!f.legacyFallback&&!f.simplified))
function actor(i,spot){const p=world.players[ids[i]]=spawnHero(world,'mechanic',i);Object.assign(p,spot);readyActor(world,ids[i]);assert.ok(clear(world,p));return p}
// Actual former 66.25m² upper wing is now a ward. Start at its real door
// outside in a valid saved position. Equip a physical ledger cart, not a
// client flag; the test subsequently uses native E and WASD only.
const ward=now[1],door=ward.walls.find(v=>v.id===ward.id+'/partition/75'),outer=ward.goals.find(g=>g.id===door.id+'/-1'),inner=ward.goals.find(g=>g.id===door.id+'/1'),pocket=floorCoverage(old[1]).pockets[1]
assert.equal(pocket.area,66.25);assert.equal(door.kind,'door')
const start=project(ward.frame,outer.local,ward.level),inside=project(ward.frame,inner.local,ward.level),target=project(ward.frame,pocket.centre,ward.level)
const cartActor=actor(0,start),s=world.store,cart=bodySlot(s,ids[0],'trailer')??issue(s,personal(s,ids[0],'body'),'carry_12');updateCarry(world);assert.ok(verify(s)&&cartActor.carry.cart&&traversable(scene,world,start,start,'cart'))
assert.ok(pass(ward,outer.local,inner.local,.45)&&interiorPath(ward,inside,target,true));assert.equal(zoneAt(ward,target).kind,'ward')
const choices=roomOptions(world,ids[0]).filter(v=>v.op==='open'&&!v.reason);assert.ok(choices.some(v=>v.subject===door.id),'actual cart approach can open private ward door')
// Actual former 52m² second-upper pocket remains an open ordinary corridor.
const hall=now[2],hallPocket=floorCoverage(old[2]).pockets[1],hallStart=hall.goals.find(g=>g.id===hall.id+'/partition/86/-1'),hallFrom=project(hall.frame,hallStart.local,hall.level),hallTo=project(hall.frame,hallPocket.centre,hall.level),hallPath=interiorPath(hall,hallFrom,hallTo)
assert.equal(hallPocket.area,52);assert.ok(hallPath);actor(1,hallFrom);assert.ok(clear(world,hallTo))
// Ground former 82m² empty wing has real exam fixtures; exact old centre is
// now occupied by actual furniture, so demonstrate an adjacent .5m point.
const exam=now[0],examPocket=floorCoverage(old[0]).pockets[0],examStart=exam.goals.find(g=>g.id===exam.id+'/zone/15/slot/1'),examFrom=project(exam.frame,examStart.local,exam.level),examTo=project(exam.frame,{x:examPocket.centre.x,y:examPocket.centre.y+.5},exam.level),examPath=interiorPath(exam,examFrom,examTo)
assert.equal(examPocket.area,82);assert.equal(zoneAt(exam,examTo).kind,'exam');assert.ok(examPath);actor(2,examFrom);assert.ok(clear(world,examTo))
const steps=exam.fixtures.find(v=>v.kind==='steps'&&v.link?.length>1&&clear(world,v.stand));assert.ok(steps);actor(3,steps.stand)

const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,f,target,cart=false,near=.16){
 const k=v.page.keyboard,r=cart?.45:.32
 for(let n=0;n<125;n++){
  const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y)
  if(d<near)return
  const score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),at=local(f.frame,v.me),ranked=dirs.slice().sort((a,b)=>score(b)-score(a))
  const next=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return pass(f,at,local(f.frame,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10}),r)})??ranked[0]
  const tick=v.world.t
  for(const key of next.keys)await k.down(key)
  try{await v.page.waitForTimeout(60);await v.wait((_,w)=>w.t>tick,'one actual walking tick',1200)}finally{for(const key of next.keys.slice().reverse())await k.up(key)}
  await v.page.waitForTimeout(70)
 }
 assert.fail('actual clinical route blocked '+JSON.stringify({floor:f.level,cart,target,position:{x:v.me.x,y:v.me.y},zone:zoneAt(f,v.me)?.id,focus:await v.page.evaluate(()=>document.activeElement?.tagName)}))
}
async function route(v,f,points,cart=false){await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await v.page.keyboard.down('c');try{for(const p of points)await steer(v,f,p,cart)}finally{await v.page.keyboard.up('c')}}
async function shot(v,name){await v.page.mouse.move(800,450);await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(180);await v.shot(name)}
await playtest({world,port:5390,production:true,viewport:{width:1600,height:900}},async({open,read})=>{
 const a=await open('clinical-cart-ward',ids[0]);await a.wait(p=>p.level===1&&p.carry.cart&&Math.hypot(p.x-start.x,p.y-start.y)<.2,'actual cart at 1.2m ward door');assert.equal(a.tiles.interiorVersion,6)
 await a.page.bringToFront();const actions=await a.hold(),row=await actions.evaluateAll((buttons,id)=>buttons.findIndex(b=>{const [subject,op]=JSON.parse(b.dataset.choice);return subject===id&&op==='open'&&b.getAttribute('aria-disabled')==='false'}),door.id)
 assert.ok(row>=0,'exact native door action row');await actions.nth(row).click();await a.wait((_,w)=>w.geo.changes[door.id]?.open,'actual ward door opened')
 await a.page.keyboard.press('Escape');await a.page.locator('#actions').waitFor({state:'hidden'});await a.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())
 await a.page.keyboard.down('c');try{await steer(a,ward,mid(door),true,.10);await steer(a,ward,inside,true,.20);await steer(a,ward,target,true)}finally{await a.page.keyboard.up('c')}
 assert.ok(a.me.carry.cart&&zoneAt(ward,a.me).kind==='ward'&&Math.hypot(a.me.x-target.x,a.me.y-target.y)<.17);assert.equal(read().store.items[cart.id].definitionId,'carry_12')
 await shot(a,'clinical-v6-ward-cart-former-66m');console.log('Actual upper ward cart passed true 1.2m door and reached exact former '+pocket.area+'m² centre, error '+Math.hypot(a.me.x-target.x,a.me.y-target.y).toFixed(2)+'m')
 const b=await open('clinical-corridor',ids[1]);await b.wait(p=>p.level===2&&Math.hypot(p.x-hallFrom.x,p.y-hallFrom.y)<.2,'actual corridor start');await route(b,hall,hallPath.slice(1));assert.ok(Math.hypot(b.me.x-hallTo.x,b.me.y-hallTo.y)<.17);await shot(b,'clinical-v6-corridor-former-52m');console.log('Actual second upper former 52m² centre reached by keyboard.')
 const c=await open('clinical-ground-exam',ids[2]);await c.wait(p=>p.level===0&&Math.hypot(p.x-examFrom.x,p.y-examFrom.y)<.2,'actual exam equipment start');await route(c,exam,examPath.slice(1));assert.equal(zoneAt(exam,c.me).kind,'exam');assert.ok(Math.hypot(c.me.x-examTo.x,c.me.y-examTo.y)<.17);await shot(c,'clinical-v6-ground-exam-former-82m');console.log('Actual former 82m² ground wing now exam with real furniture; traversed to standable point 0.5m from old centre.')
 const d=await open('clinical-stairs',ids[3]);await d.wait(p=>p.level===0,'real hospital stair at ground');await d.page.bringToFront();const stairs=await d.hold();await stairs.filter({hasText:'Подняться'}).first().click();await d.wait(p=>p.level===1,'actual physical staircase into first upper floor',12000);await d.page.keyboard.press('Escape');await shot(d,'clinical-v6-upper-stairs')
 console.log('Actual clinical V6: 4 profiles, two exact formerly isolated centres, exam role and actual cart/door/stairs; map and inventory native.')
})
