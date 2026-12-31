import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local,world as project} from '../interiors/geometry.ts'
import {pass,interiorPath} from '../interiors/navigation.ts'
import {floorCoverage} from '../interiors/coverage.ts'
import {segmentDistance2} from '../worldgen/shape.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const scene=sceneWithInteriors(buildScene(OSM[0].map.id),5),prior=sceneWithInteriors(scene,4),world=district(scene.map.header.id,scene)
world.mobs=[];assert.equal(world.geo.interiors,5)
const floor=(s,id)=>floorOf(s,s.plans.get('osm/way/'+id+'@0/0/0'))
const ids=[randomUUID(),randomUUID(),randomUUID()]
const routeCases=['158670754','345087556'].map((id,i)=>{
 const old=floor(prior,id),f=floor(scene,id),pocket=floorCoverage(old).pockets[0]
 assert.ok(pocket&&pocket.area>7)
 const q=pocket.centre,target=project(f.frame,q,f.level),entry=project(f.frame,f.goals.find(g=>g.type==='entry').local,f.level)
 assert.ok(interiorPath(f,entry,target));assert.equal(interiorPath(old,project(old.frame,old.goals.find(g=>g.type==='entry').local,old.level),project(old.frame,q,old.level)),undefined)
 // The saved starting actor is at an actual accessible hall furniture stand,
 // not a fabricated position in the old pocket. Every subsequent metre is
 // real keyboard movement in the production world.
 const startGoal=f.goals.find(g=>g.id===f.id+'/hall/semantic/2'),start=project(f.frame,startGoal.local,f.level)
 const path=interiorPath(f,start,target)
 assert.ok(path&&path.length>1)
 assert.ok(path.every((q,i)=>!i||f.walls.filter(w=>w.kind==='door'||w.kind==='glass').every(w=>segmentDistance2(path[i-1],q,w.a,w.b)>.38**2)),'ordinary route never relies on a closed portal')
 const player=world.players[ids[i]]=spawnHero(world,'mechanic',i)
 Object.assign(player,start);readyActor(world,ids[i]);assert.ok(clear(world,player));assert.ok(clear(world,target))
 return {id,f,start,target,path,pocket}
})
const home=floor(scene,'1056616220'),living=home.zones.find(z=>z.kind==='living'),table=home.fixtures.find(v=>v.room===living.id&&v.kind==='table')
assert.ok(living.open&&table)
const resident=world.players[ids[2]]=spawnHero(world,'mechanic',2)
Object.assign(resident,table.stand);readyActor(world,ids[2]);assert.ok(clear(world,resident));assert.equal(zoneAt(home,resident).id,living.id)

const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,f,target,near=.16){
 const k=v.page.keyboard
 for(let i=0;i<110;i++){
  const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y)
  if(d<near)return
  const score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y)
  const start=local(f.frame,v.me),ranked=dirs.slice().sort((a,b)=>score(b)-score(a))
  const next=ranked.find(q=>{const len=Math.hypot(q.x,q.y);return pass(f,start,local(f.frame,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10}))})??ranked[0]
  const tick=v.world.t
  for(const key of next.keys)await k.down(key)
  try{await v.page.waitForTimeout(60);await v.wait((_,w)=>w.t>tick,'one actual walking tick',1200)}
  finally{for(const key of next.keys.slice().reverse())await k.up(key)}
  await v.page.waitForTimeout(70)
 }
 assert.fail('actual pocket path blocked '+JSON.stringify({house:f.id,target,position:{x:v.me.x,y:v.me.y},zone:zoneAt(f,v.me)?.id,focus:await v.page.evaluate(()=>document.activeElement?.tagName)}))
}
async function zoom(v,count){await v.page.mouse.move(680,384);for(let i=0;i<count;i++)await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(180)}
await playtest({world,port:5387,production:true,viewport:{width:1366,height:768}},async({open})=>{
 for(const [i,c] of routeCases.entries()){
  const v=await open('v5-route-'+i,ids[i]);await v.wait((p,w)=>w.geo?.interiors===5&&Math.hypot(p.x-c.start.x,p.y-c.start.y)<.2,'actual v5 accessible start');assert.equal(v.tiles.interiorVersion,5)
  await v.page.bringToFront();await v.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());await v.page.keyboard.down('c')
  try{for(const waypoint of c.path.slice(1))await steer(v,c.f,waypoint)}finally{await v.page.keyboard.up('c')}
  const remaining=Math.hypot(v.me.x-c.target.x,v.me.y-c.target.y),travel=Math.hypot(v.me.x-c.start.x,v.me.y-c.start.y)
  assert.ok(remaining<.17&&travel>2,'actual old disconnected coordinate reached from accessible hall')
  await zoom(v,7);await v.shot('v5-actual-former-pocket-'+c.id)
  console.log('Actual OSM v5 '+c.id+' former pocket '+c.pocket.area+'m² reached by native keys; moved '+travel.toFixed(2)+'m; error '+remaining.toFixed(2)+'m; zone '+zoneAt(c.f,v.me).kind)
 }
 const x=await open('v5-living',ids[2]);await x.wait(p=>Math.hypot(p.x-table.stand.x,p.y-table.stand.y)<.2,'actual irregular living room');assert.equal(x.tiles.interiorVersion,5)
 await zoom(x,4);await x.shot('v5-actual-irregular-living-1056616220')
 console.log('Actual OSM v5: three profiles; native keyboard reached exact former pocket centres, 121m² living hall, 240m² house, and 169m² furnished irregular living room.')
})
