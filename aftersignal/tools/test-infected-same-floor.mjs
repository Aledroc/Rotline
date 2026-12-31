import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'
import {sameFloorFixture} from '../tests/same-floor-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
world.settlement.day={rain:0,tempC:16}
const f=sameFloorFixture(world,scene),player=world.players[id]=spawnHero(world,'mechanic')
// The noise is environmental, not an exposed player; a visible live target
// can legitimately pre-empt sound investigation. Observe the actual server
// from the valid ground-level hospital entrance, not through an AI test switch.
Object.assign(player,{...world.sites[4].outside,level:0})
const body={...f.listener,hp:73,cool:0,populationSlot:0,arms:[12,0]}
const cell=cellId(body);body.populationGroup=cell;populate(world,body,'resident');body.form='ordinary'
world.mobs=[body];world.population={version:1,groups:{[cell]:{id:cell,cell,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}},last:0}
const root=body.lootRoot,items=[...world.store.roots[root].contents],uid=body.uid
const finish=f.arrival.steps[1],mid={x:finish.x+finish.toward.x*.002,y:finish.y+finish.toward.y*.002}
const crossed=m=>(m.x-mid.x)*finish.toward.x+(m.y-mid.y)*finish.toward.y>=.4
emit(world,{...f.source,type:'glass',radius:58,t:world.t})
await playtest({world,port:5275},async({open,read})=>{
 const view=await open('same-floor-zombie',id,{enter:false}),leaks=[]
 view.page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.mobs?.some(m=>m.heard!==undefined||m.remoteGoal!==undefined||m.remoteConsumed!==undefined)||
     packet.events?.some(e=>e.steps!==undefined||e.finish!==undefined||e.finishPortal!==undefined))leaks.push(packet)
 }))
 await view.enter()
 await view.wait((me,w)=>w.mobs.some(m=>m.uid===uid),'исходный заражённый на том же этаже')
 await view.shot('same-floor-before')
 await view.wait(()=>read().geo.changes[f.gates[0].id]?.broken===true,'первый действительный проём',25000)
 await view.shot('same-floor-first-door')
 try{await view.wait((me,w)=>w.mobs.some(m=>m.uid===uid&&m.level===1&&crossed(m))&&
   read().geo.changes[f.gates[1].id]?.broken===true,'перешёл через второй проём без новой подсказки',30000)}catch(error){
  const state=read();console.log('ROUTE_DIAGNOSTIC',JSON.stringify({t:state.t,actor:state.mobs.find(m=>m.uid===uid),group:state.population?.groups[cell],gates:f.gates.map(e=>({id:e.id,change:state.geo.changes[e.id]})),steps:f.arrival.steps}));throw error
 }
 const saved=read(),z=saved.mobs.find(m=>m.uid===uid)
 assert.ok(z);assert.equal(z.level,1);assert.deepEqual(saved.store.roots[root].contents,items);assert.equal(saved.store.roots[root].where.level,1)
 assert.equal(saved.mobs.filter(m=>m.uid===uid).length,1);assert.equal(saved.population.groups[cell].dead.length,0)
 assert.deepEqual(leaks,[])
 await view.shot('same-floor-crossed')
 console.log('Same-floor two physical portals, original body/stock, no hidden memory on wire')
})
