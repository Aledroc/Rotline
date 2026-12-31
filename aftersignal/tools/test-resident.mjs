import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {residentAt,residentStations} from '../community/resident.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {initialize} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene)
const r=residentAt(world),stations=residentStations(world)
assert.ok(r&&stations&&r.station==='parts')
world.mobs=[]
world.t=(21*60-1100)*50-240
function spot(p){
 for(const radius of [1.05,1.25,.78])for(let i=0;i<16;i++){
  const a=i*Math.PI/8,q={x:p.x+Math.cos(a)*radius,y:p.y+Math.sin(a)*radius,level:p.level??0}
  if(planAt(scene,q)?.id===planAt(scene,p)?.id&&traversable(scene,world,q,q)&&traversable(scene,world,q,p,'hand'))return q
 }
 throw Error('No reachable resident approach')
}
const ids=[randomUUID(),randomUUID()],slots=['lev-workshop','lev-office']
for(const [i,id] of ids.entries())world.players[id]=Object.assign(spawnHero(world,'mechanic',i),spot(i?stations.office.point:stations.parts.point))
initialize(world)
world.sent=true;world.campaign.supplies=2
const resident=v=>v.world.campaign.resident
const talk=async v=>{
 await v.page.bringToFront()
 const options=await v.hold()
 await options.filter({hasText:'Поговорить с Львом'}).first().click()
}
await playtest({world,port:5276},async({open,read,restart})=>{
 const a=await open(slots[0],ids[0])
 await a.wait(()=>resident(a)?.station==='parts'&&!resident(a)?.leg,'real workshop resident')
 await a.shot('lev-at-stock')
 await talk(a)
 await a.wait(p=>p.notice?.text.includes('2 из 3')&&p.notice.text.includes('Лев'),'contextual real progress')
 const introduced=resident(a).firstTalkAt
 assert.ok(Number.isFinite(introduced))
 await a.shot('lev-dialogue')
 const b=await open(slots[1],ids[1])
 await b.wait(()=>resident(b)?.firstTalkAt===introduced,'one shared resident')
 await b.page.bringToFront()
 // The office profile cannot interact with a resident behind closed doors.
 const distant=await b.hold()
 assert.equal(await distant.filter({hasText:'Поговорить с Львом'}).count(),0)
 await b.page.keyboard.press('Escape')
 await a.wait(()=>resident(a)?.leg?.to==='office'&&distance(resident(a),stations.parts.point)>.8,'actual scheduled walking',23000)
 await a.page.bringToFront();await a.shot('lev-walking')
 // Save while walking, not just at an endpoint.
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 let saved
 for(let i=0;i<50;i++){
  saved=read()
  if(saved.campaign.resident?.leg?.to==='office'&&Object.values(saved.players).every(p=>!p.online))break
  await new Promise(resolve=>setTimeout(resolve,30))
 }
 assert.ok(saved.campaign.resident.leg?.to==='office')
 assert.equal(saved.campaign.resident.firstTalkAt,introduced)
 await restart()
 for(const [i,v] of [a,b].entries()){
  await v.page.goto('http://127.0.0.1:5276/?profile=1&player='+slots[i])
  await v.page.locator('#enter').waitFor();await v.enter()
 }
 await b.wait(()=>resident(b)?.station==='office'&&!resident(b)?.leg,'continued same stopped route after restart',30000)
 assert.equal(resident(b).home,saved.campaign.resident.home)
 assert.equal(resident(b).firstTalkAt,introduced)
 assert.ok(distance(resident(b),stations.office.point)<.015)
 assert.equal(b.world.sites[2].open,false,'no exterior door opened')
 assert.ok(Object.entries(b.world.geo.changes).some(([id,c])=>id.includes('/partition/')&&c.open),'actual internal door opened')
 await b.page.bringToFront();await b.shot('lev-office')
 await talk(b)
 await b.wait(p=>p.notice?.text.includes('дежурство')&&p.notice.text.includes('2 из 3'),'truthful second conversation')
 assert.equal(b.world.campaign.supplies,2,'no invented quest delivery')
 assert.equal(b.world.campaign.won,false)
 await b.shot('lev-office-dialogue')
 console.log('Two native Chromium profiles: same persistent citizen, real scheduled travel and gates, no out-of-reach talk, mid-route restart, original native working pose')
})

