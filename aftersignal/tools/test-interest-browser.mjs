import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {pointOf} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'

const key='training',scene=buildScene(key),world=district(key,scene),ids=[randomUUID(),randomUUID()]
const plan=scene.plans.get(world.sites[0].plan)
const entry=plan.walls.find(w=>w.id===plan.entry)
assert.ok(entry?.normal)
const start={...offset(pointOf(entry),entry.normal,-1.05),level:0}
const locations=[start,{x:160,y:160,level:0}]
const bodies=world.mobs.slice(0,7)
let cursor=0
for(const [i,id] of ids.entries()){
 const p=world.players[id]=spawnHero(world,i?'medic':'mechanic',i)
 Object.assign(p,locations[i]);assert.ok(clear(world,p))
 const spots=[]
 for(const r of [18,20,22])for(let n=0;n<36;n++){
  const angle=n*Math.PI/18,q={x:p.x+Math.cos(angle)*r,y:p.y+Math.sin(angle)*r,level:0}
  if(clear(world,q)&&visible(world,q,p)&&spots.every(v=>Math.hypot(v.x-q.x,v.y-q.y)>1.1))spots.push(q)
 }
 assert.ok(spots.length>=24)
 for(const q of spots.slice(0,24)){
  const m=bodies[cursor]??{...q,hp:100,cool:120}
  Object.assign(m,q,{hp:100,cool:120})
  if(m.lootRoot)followStock(world,m)
  else populate(world,m,'resident')
  m.form=chooseForm(world.store.seed,m.uid)
  m.sight={yaw:Math.atan2(p.y-q.y,p.x-q.x),progress:{[id]:1},last:{x:p.x,y:p.y,level:0,until:300}}
  bodies[cursor++]=m
 }
}
// Reuse existing resident bodies/stock roots as in the live profile fixture.
world.mobs=bodies
const diagnostics=[{projected:0,global:0},{projected:0,global:0}]
function watch(index){
 return page=>page.on('websocket',socket=>{
  if(new URL(socket.url()).pathname!=='/play')return
  socket.on('framereceived',({payload})=>{
   const p=JSON.parse(payload.toString())
   if(p.snapshotV1===1)diagnostics[index][p.interestV1===1?'projected':'global']++
  })
 })
}
await playtest({world,port:5261},async({open})=>{
 const a=await open('aoi-door',ids[0],{query:'&aoi=1',beforeGoto:watch(0)})
 const b=await open('aoi-field',ids[1],{query:'&aoi=1',beforeGoto:watch(1)})
 await a.wait((p,w)=>diagnostics[0].projected>0&&w.mobs.length<48,'AOI local view',16000)
 await b.wait((p,w)=>diagnostics[1].projected>0&&w.mobs.length<48,'AOI distant view',16000)
 const mine=new Set(bodies.slice(0,24).map(m=>m.uid))
 assert.ok(a.world.mobs.some(m=>mine.has(m.uid)))
 assert.ok(a.world.mobs.every(m=>mine.has(m.uid)))
 assert.ok(b.world.mobs.every(m=>!mine.has(m.uid)))
 assert.ok(Object.values(a.world.players).filter(p=>p.online).length===2)
 await a.page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor()
 await a.shot('aoi-local-door')
 await a.page.keyboard.press('e')
 await a.wait((p,w)=>w.sites[0].open,'real door action with projected world')
 await a.shot('aoi-door-open')
 await b.shot('aoi-distant-group')
 const initial=a.frames
 await a.page.reload();await a.enter()
 await a.wait(()=>a.frames>initial,'rejoin after projection')
 assert.ok(a.world.mobs.some(m=>mine.has(m.uid)))
 assert.equal(a.world.sites[0].open,true)
 assert.ok(diagnostics[0].global>0&&diagnostics[1].global>0,'initial full frames retained')
 console.log('AOI real browser',diagnostics)
})
