import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local,world as project,mid} from '../interiors/geometry.ts'
import {interiorPath,pass} from '../interiors/navigation.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
const base=buildScene('osm-47.141,9.521~map'),scene=sceneWithInteriors(base,10),oldScene=sceneWithInteriors(base,9),world=district(scene.map.header.id,scene),oldWorld=district(oldScene.map.header.id,oldScene);world.mobs=[];oldWorld.mobs=[]
const get=(s,id,level=0)=>floorOf(s,s.plans.get('osm/way/'+id+'@'+level+'/0/0'))
const home=get(scene,'1056616220'),office=get(scene,'1057614982'),upper=get(scene,'1057614982',1),oldHome=get(oldScene,'1056616220'),oldOffice=get(oldScene,'1057614982');assert.equal(home.architecture,10);assert.equal(office.architecture,10);assert.equal(upper.architecture,10);assert.equal(oldHome.architecture,undefined)
const at=(f,type,i=0)=>project(f.frame,f.goals.filter(q=>q.type===type)[i].local,f.level),houseStart=at(home,'entry'),officeStart=at(office,'entry',1),stairs=office.fixtures.find(v=>v.kind==='steps');assert.ok(stairs?.link.includes(upper.id))
const newIds=[randomUUID(),randomUUID(),randomUUID()],oldIds=[randomUUID(),randomUUID()]
function actor(w,id,where,i){const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,where);readyActor(w,id);assert.ok(clear(w,p),'real accessible start '+JSON.stringify(where))}
// Identical actual native starting points in both saved geometry versions,
// never teleported after play begins. The new route uses keyboard and real E.
actor(oldWorld,oldIds[0],houseStart,0);actor(oldWorld,oldIds[1],officeStart,1);actor(world,newIds[0],houseStart,0);actor(world,newIds[1],officeStart,1);actor(world,newIds[2],stairs.stand,2)
function destination(f,start,kinds,fixtureKind){const choices=f.zones.filter(z=>kinds.includes(z.kind)&&z.door).map(z=>{
 const door=f.walls.find(e=>e.id===z.door),goals=f.goals.filter(g=>g.id.startsWith(door.id+'/')),outside=goals.find(g=>zoneAt(f,project(f.frame,g.local,f.level)).id!==z.id),inside=goals.find(g=>zoneAt(f,project(f.frame,g.local,f.level)).id===z.id),fixture=f.fixtures.find(v=>v.room===z.id&&v.kind===fixtureKind)
 if(!outside||!inside||!fixture)return;return {z,door,outside:project(f.frame,outside.local,f.level),inside:project(f.frame,inside.local,f.level),target:fixture.stand,fixture}
 }).filter(Boolean).sort((a,b)=>Math.hypot(a.outside.x-start.x,a.outside.y-start.y)-Math.hypot(b.outside.x-start.x,b.outside.y-start.y));const c=choices[0];assert.ok(c);c.path=interiorPath(f,start,c.outside);c.inner=interiorPath(f,c.inside,c.target);assert.ok(c.path&&c.inner);return c}
const bed=destination(home,houseStart,['bedroom'],'cot'),work=destination(office,officeStart,['office','study'],'desk')
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,f,target,near=.16){const k=v.page.keyboard;for(let i=0;i<130;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return
 const score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),start=local(f.frame,v.me),ranked=dirs.slice().sort((a,b)=>score(b)-score(a)),next=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return pass(f,start,local(f.frame,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10}))})??ranked[0],tick=v.world.t
 for(const key of next.keys)await k.down(key);try{await v.page.waitForTimeout(60);await v.wait((_,w)=>w.t>tick,'one actual walking tick',1200)}finally{for(const key of next.keys.slice().reverse())await k.up(key)}await v.page.waitForTimeout(70)
 }assert.fail('native architecture route blocked '+JSON.stringify({plan:f.id,target,player:{x:v.me.x,y:v.me.y},zone:zoneAt(f,v.me)?.id,focus:await v.page.evaluate(()=>document.activeElement?.tagName)}))}
async function route(v,f,points){await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await v.page.keyboard.down('c');try{for(const p of points)await steer(v,f,p)}finally{await v.page.keyboard.up('c')}}
async function shot(v,name,zoom=4){await v.page.bringToFront();await v.page.mouse.move(680,384);for(let n=0;n<zoom;n++)await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(200);await v.shot(name)}
async function enterRoom(v,f,c,start){await route(v,f,c.path.slice(1));assert.ok(Math.hypot(v.me.x-c.outside.x,v.me.y-c.outside.y)<.2);const actions=await v.hold(),row=await actions.evaluateAll((buttons,id)=>buttons.findIndex(b=>{const [subject,op]=JSON.parse(b.dataset.choice);return subject===id&&op==='open'&&b.getAttribute('aria-disabled')==='false'}),c.door.id);assert.ok(row>=0,'exact native door '+c.door.id);await actions.nth(row).click();await v.wait((_,w)=>w.geo.changes[c.door.id]?.open,'actual closed room door opened');await v.page.keyboard.press('Escape');await v.page.locator('#actions').waitFor({state:'hidden'});await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await v.page.keyboard.down('c');try{await steer(v,f,mid(c.door),.09);await steer(v,f,c.inside,.15);for(const q of c.inner.slice(1))await steer(v,f,q)}finally{await v.page.keyboard.up('c')}const error=Math.hypot(v.me.x-c.target.x,v.me.y-c.target.y),travel=Math.hypot(v.me.x-start.x,v.me.y-start.y);assert.ok(error<.2&&travel>1.5&&zoneAt(f,v.me).id===c.z.id);return {door:c.door.id,room:c.z.label,fixture:c.fixture.kind,error,travel}}
await playtest({world:oldWorld,port:5467,production:true,viewport:{width:1366,height:768}},async({open})=>{
 const a=await open('architecture-old-house',oldIds[0]);await a.wait(p=>Math.hypot(p.x-houseStart.x,p.y-houseStart.y)<.2,'actual old house same entry');assert.equal(a.tiles.interiorVersion,9);await shot(a,'architecture-v9-actual-house-entry',4)
 const b=await open('architecture-old-office',oldIds[1]);await b.wait(p=>Math.hypot(p.x-officeStart.x,p.y-officeStart.y)<.2,'actual old office same side entrance');assert.equal(b.tiles.interiorVersion,9);await shot(b,'architecture-v9-actual-office-side-entry',2)
})
await playtest({world,port:5468,production:true,viewport:{width:1366,height:768}},async({open,read,restart})=>{
 const a=await open('architecture-house',newIds[0]);await a.wait((p,w)=>w.geo.interiors===10&&Math.hypot(p.x-houseStart.x,p.y-houseStart.y)<.2,'actual new house same entry');assert.equal(a.tiles.interiorVersion,10);await shot(a,'architecture-v10-actual-house-entry',4)
 const homeRoute=await enterRoom(a,home,bed,houseStart);await a.shot('architecture-v10-actual-house-bedroom');assert.ok(read().geo.changes[bed.door.id]?.open)
 const b=await open('architecture-office',newIds[1]);await b.wait(p=>Math.hypot(p.x-officeStart.x,p.y-officeStart.y)<.2,'actual new office same side entrance');assert.equal(b.tiles.interiorVersion,10);await shot(b,'architecture-v10-actual-office-side-entry',2)
 const workRoute=await enterRoom(b,office,work,officeStart);await b.page.mouse.move(680,384);await b.page.mouse.wheel(0,-100);await b.page.waitForTimeout(180);await b.shot('architecture-v10-actual-office-workroom')
 const c=await open('architecture-stairs',newIds[2]);await c.wait(p=>p.level===0&&Math.hypot(p.x-stairs.stand.x,p.y-stairs.stand.y)<.2,'actual stairs stand');await c.page.bringToFront();const actions=await c.hold();await actions.filter({hasText:'Подняться'}).first().click();await c.wait(p=>p.level===1,'actual linked office upper floor',12000);await c.page.keyboard.press('Escape');await shot(c,'architecture-v10-actual-office-upper',2)
 await Promise.all([a,b,c].map(v=>v.page.goto('about:blank')));await restart();const restored=await open('architecture-restored',newIds[0]);await restored.wait((p,w)=>w.geo.interiors===10&&w.geo.changes[bed.door.id]?.open&&zoneAt(home,p).id===bed.z.id,'actual same native V10 door and room after restart');assert.equal(restored.tiles.interiorVersion,10)
 console.log('ROTLINE_ACTUAL_ARCHITECTURE_BROWSER '+JSON.stringify({actualMap:scene.map.header.id,home:homeRoute,office:workRoute,realStairFloor:1,restart:true,beforeSameStart:true}))
})
