import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import test from 'node:test'
import {district} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {hear} from '../sound/propagation.ts'
import {buildScene} from '../worldgen/loader.ts'
import {createScene,planAt,setOpen,traversable} from '../worldgen/scene.ts'

const scene=buildScene('training')
const plan=scene.plans.get(scene.map.places[4].plan!)!
const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
const listeners=[
 {x:1077,y:996.72,level:1},{x:1077,y:998.28,level:1},
 {x:1086,y:998.28,level:1},{x:1103,y:996.72,level:1},
 {x:1074,y:991.325,level:1},{x:1065,y:985,level:0}
]

test('Акустика · общая сцена не смешивает двери, дождь и источники разных миров',()=>{
 const a=district('training',scene),b=district('training',scene)
 const cueA={seq:1,x:stair.stand.x,y:stair.stand.y,level:0,type:'glass',radius:58,t:0}
 const cueB={...cueA}
 for(const [i,opened] of [false,true,false,true].entries()){
  setOpen(a,door,opened);setOpen(b,door,!opened)
  a.settlement.day={rain:i%2,tempC:16};b.settlement.day={rain:(i+1)%2,tempC:16}
  cueA.x=stair.stand.x+(i%2)*1.5;cueB.x=stair.stand.x+((i+1)%2)*1.5
  const referenceA=district('training',createScene(scene.map))
  const referenceB=district('training',createScene(scene.map))
  setOpen(referenceA,door,opened);setOpen(referenceB,door,!opened)
  referenceA.settlement.day={...a.settlement.day};referenceB.settlement.day={...b.settlement.day}
  const expectedA=listeners.map(listener=>hear(referenceA,{...cueA},listener))
  const expectedB=listeners.map(listener=>hear(referenceB,{...cueB},listener))
  for(let n=listeners.length-1;n>=0;n--){
   assert.deepEqual(hear(a,cueA,listeners[n]),expectedA[n])
   assert.deepEqual(hear(b,cueB,listeners[n]),expectedB[n])
  }
 }
})

test('Акустика · много движущихся источников не меняют прежний результат',()=>{
 const w=district('training',scene),listener=listeners[0]
 const cue={seq:1,x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:0}
 const first=hear(w,cue,listener)
 assert.ok(first)
 for(let i=0;i<1200;i++){
  cue.x=stair.stand.x+1.5+(i%40)*.003
  cue.y=stair.stand.y+Math.floor(i/40)*.003
  assert.ok(hear(w,cue,listener))
 }
 cue.x=stair.stand.x+1.5;cue.y=stair.stand.y
 assert.deepEqual(hear(w,cue,listener),first)
 setOpen(w,door,true)
 const opened=hear(w,cue,listener)
 assert.ok(opened&&opened.cost<first.cost)
 setOpen(w,door,false)
 assert.deepEqual(hear(w,cue,listener),first)
})

test('Акустика · 960 результатов совпадают с опубликованным графом',()=>{
 const w=district('training',scene),points:{x:number,y:number,level:number}[]=[]
 for(let y=987;y<=1005&&points.length<120;y+=.8)for(let x=1073;x<=1106&&points.length<120;x+=.8){
  const p={x,y,level:1}
  if(planAt(scene,p)?.id===upper.id&&traversable(scene,w,p,p))points.push(p)
 }
 assert.equal(points.length,120)
 const results=[]
 for(const rain of [0,1])for(const open of [false,true])for(const dx of [0,1.5]){
  w.settlement.day={rain,tempC:16};setOpen(w,door,open)
  const cue={seq:1,x:stair.stand.x+dx,y:stair.stand.y,level:0,type:'glass',radius:58,t:0}
  for(const listener of points){
   const arrival=hear(w,cue,listener)
   // Compare the published prefix as well as the unchanged cost and last opening.
   if(arrival?.steps){
    const stairIndex=arrival.steps.findIndex(step=>step.nextLevel!==undefined)
    const prefix=arrival.steps.slice(0,stairIndex+1)
    if(prefix.length>1)arrival.steps=prefix
    else delete arrival.steps
   }
   results.push(arrival??null)
  }
 }
 const normalize=(value:unknown):unknown=>{
  if(typeof value==='number')return Math.round(value*1e8)/1e8
  if(Array.isArray(value))return value.map(normalize)
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,normalize(v)]))
  return value
 }
 // Baseline from e858783; rounding to 10 nm avoids platform float noise.
 const digest=createHash('sha256').update(JSON.stringify(normalize(results))).digest('hex')
 assert.equal(results.length,960)
 assert.equal(digest,'719364502394737943effd1db8c6c057db317b4a2fe4f8e84a13dde3c4befe80')
})
