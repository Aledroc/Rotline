import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
world.mobs=[]
const p=world.players[id]=spawnHero(world,'mechanic',0);Object.assign(p,{x:1025,y:962,level:0})
assert.ok(clear(world,p))
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const point=p=>({x:p.x,y:p.y})
await playtest({world,port:5313,production:true},async({open})=>{
 const sent=[];const a=await open('held',id,{beforeGoto:async page=>page.on('websocket',socket=>socket.on('framesent',({payload})=>{const v=JSON.parse(payload.toString());if(v.inputSeq)sent.push({x:v.x,y:v.y,seq:v.inputSeq,at:Date.now()})}))})
 const page=a.page,k=page.keyboard
 await page.bringToFront()
 let from=point(a.me)
 await k.down('s');await a.wait(m=>dist(m,from)>.2,'начало движения')
 let trace=[];for(let i=0;i<7;i++){await page.waitForTimeout(250);trace.push(point(a.me))}
 assert.ok(trace.slice(1).every((p,i)=>dist(p,trace[i])>.12),'held key continuous in free terrain '+JSON.stringify(trace))
 await k.up('s');await page.waitForTimeout(200);from=point(a.me);await page.waitForTimeout(300);assert.ok(dist(a.me,from)<.04,'release stopped')
 // A modal deliberately neutralizes input. Continuing to physically hold the
 // movement key causes OS repeated down events once the modal closes.
 await k.down('w');await a.wait(m=>dist(m,from)>.2,'reverse started')
 await k.press('i');await page.locator('#kit').waitFor()
 await page.waitForTimeout(200);const stopped=point(a.me);await page.waitForTimeout(250);assert.ok(dist(a.me,stopped)<.04,'modal neutral')
 await k.press('i');await page.locator('#kit').waitFor({state:'hidden'})
 await k.down('w');await a.wait(m=>dist(m,stopped)>.2,'held key recovered after menu',1800)
 await k.up('w')
 await page.waitForTimeout(200);from=point(a.me);await page.waitForTimeout(300);assert.ok(dist(a.me,from)<.04,'released again')
 // Missed keyup on loss of focus must stop, without a stuck stale input.
 await k.down('s');await a.wait(m=>dist(m,from)>.2,'move before blur')
 await page.evaluate(()=>dispatchEvent(new Event('blur')));await page.waitForTimeout(200);from=point(a.me);await page.waitForTimeout(400);assert.ok(dist(a.me,from)<.04,'blur neutral')
 await k.up('s')
 await a.shot('held-movement')
 console.log('Held movement, reverse, modal recovered via repeated keydown, release and focus lost; packets',sent.length)
})
