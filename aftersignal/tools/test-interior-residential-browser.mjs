import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {OSM} from '../worldgen/catalog.ts'
import {buildScene} from '../worldgen/loader.ts'
import {sceneWithInteriors} from '../worldgen/scene.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {local,world as project,mid} from '../interiors/geometry.ts'
import {pass} from '../interiors/navigation.ts'
import {roomOptions} from '../interiors/actions.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const scene=sceneWithInteriors(buildScene(OSM[0].map.id),4),world=district(scene.map.header.id,scene)
world.mobs=[];assert.equal(world.geo.interiors,4)
const home=floorOf(scene,scene.plans.get('osm/way/1056616220@0/0/0')),big=floorOf(scene,scene.plans.get('osm/way/1209337485@0/0/0'))
assert.ok(home&&big)
const living=home.zones.find(z=>z.kind==='living'),table=home.fixtures.find(v=>v.room===living.id&&v.kind==='table')
assert.ok(living.open&&table)
const bedrooms=big.zones.filter(z=>z.kind==='bedroom')
const ids=[randomUUID(),randomUUID()],a=world.players[ids[0]]=spawnHero(world,'mechanic',0),b=world.players[ids[1]]=spawnHero(world,'mechanic',1)
Object.assign(a,table.stand);readyActor(world,ids[0])
assert.ok(clear(world,a));assert.equal(zoneAt(home,a).id,living.id)
let bedroom,door,inside
for(const z of bedrooms){
 const e=big.walls.find(v=>v.id===z.door)
 const external=big.goals.find(g=>g.id===e.id+'/-1'),internal=big.goals.find(g=>g.id===e.id+'/1')
 Object.assign(b,project(big.frame,external.local,big.level));readyActor(world,ids[1])
 const choices=roomOptions(world,ids[1]).filter(x=>x.op==='open'&&!x.reason)
 if(clear(world,b)&&choices.length===1&&choices[0].subject===e.id){bedroom=z;door=e;inside=project(big.frame,internal.local,big.level);break}
}
assert.ok(bedroom&&inside&&door,'one real private door with unobstructed approach')
const start={x:b.x,y:b.y}
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
// Walk through the actual generated aperture with real keyboard input.
// The narrow jamb is only 90cm wide; a long diagonal pulse can hit it even
// though the straight route is valid. Align on the threshold before crossing.
async function steer(v,target,near=.16){
 await v.page.bringToFront();const k=v.page.keyboard;await k.down('c')
 try{
  for(let i=0;i<80;i++){
   const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y)
   if(d<near)return
   const score=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y)
   const start=local(big.frame,v.me)
   const ranked=dirs.slice().sort((a,b)=>score(b)-score(a))
   const next=ranked.find(q=>{
    const len=Math.hypot(q.x,q.y),end=local(big.frame,{x:v.me.x+q.x/len*.10,y:v.me.y+q.y/len*.10})
    return pass(big,start,end)
   })??ranked[0]
   const tick=v.world.t
   for(const key of next.keys)await k.down(key)
   try{await v.page.waitForTimeout(60);await v.wait((_,w)=>w.t>tick,'one actual walking tick',1200)}
   finally{for(const key of next.keys.slice().reverse())await k.up(key)}
   await v.page.waitForTimeout(70)
  }
  assert.fail('failed to walk through actual bedroom door '+JSON.stringify({initial:start,actual:{x:v.me.x,y:v.me.y},target,inside,door:{a:door.a,b:door.b,open:v.world.geo.changes[door.id]?.open},zone:zoneAt(big,v.me)?.id,menuVisible:await v.page.locator('#actions').isVisible(),focus:await v.page.evaluate(()=>document.activeElement?.tagName)}))
 }finally{await k.up('c')}
}
await playtest({world,port:5387,production:true,viewport:{width:1366,height:768}},async({open})=>{
 const x=await open('residential-living',ids[0])
 await x.wait((p,w)=>w.geo?.interiors===4&&Math.hypot(p.x-table.stand.x,p.y-table.stand.y)<.2,'actual open living room')
 assert.equal(x.tiles.interiorVersion,4)
 await x.page.mouse.move(680,384);for(let i=0;i<4;i++)await x.page.mouse.wheel(0,-100)
 await x.page.waitForTimeout(200);await x.shot('residential-v4-irregular-living')
 const y=await open('residential-bedroom',ids[1])
 await y.wait((p,w)=>w.geo?.interiors===4&&Math.hypot(p.x-start.x,p.y-start.y)<.2,'actual mansion bedroom door')
 assert.equal(y.tiles.interiorVersion,4)
 await y.page.bringToFront()
 const actions=await y.hold(),choice=actions.filter({hasText:'Открыть дверь'})
 await choice.first().click()
 await y.wait((_,w)=>w.geo.changes[door.id]?.open,'actual private door opens')
 await y.page.keyboard.press('Escape')
 await y.page.locator('#actions').waitFor({state:'hidden'})
 await y.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur())
 await steer(y,mid(door),.10)
 await steer(y,inside,.24)
 assert.equal(zoneAt(big,y.me).id,bedroom.id)
 await y.page.mouse.move(680,384);for(let i=0;i<7;i++)await y.page.mouse.wheel(0,-100)
 await y.page.waitForTimeout(200);await y.shot('residential-v4-mansion-entered')
 console.log('Actual OSM v4: two profiles, irregular open living room, mansion private door opened through native menu and crossed by keyboard.')
})
