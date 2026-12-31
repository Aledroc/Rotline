import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {deflateRawSync} from 'node:zlib'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {interestGroups,roomInterests,selectInterest} from '../network/interest.ts'
const centers=Array.from({length:16},(_,i)=>({x:160+(i%4)*512,y:160+Math.floor(i/4)*512}))
const cohort=(i,scattered)=>scattered?centers[i%16]:{x:1013,y:971}
function fixture(count,scatter,t){
 const players={},viewers=[]
 for(let i=0;i<count;i++){
  const c=cohort(i,scatter),id='p'+i
  const p={x:c.x+(i%4)*1.5,y:c.y+Math.floor(i/16)*1.5,level:0}
  viewers.push({id,...p,radius:256})
  players[id]={...p,online:true,hp:100,energy:100-t*.013,water:100-t*.009,food:100-t*.003,
   motion:{yaw:0,pace:0,step:0,crouch:0},vital:{life:1,revision:0,body:100,blood:100,wet:0,cold:0,down:undefined},
   body:Array.from({length:12},(_,j)=>({zone:j,loss:0,trauma:0,remaining:0,bandaged:false})),
   bag:{carry_01:1,med_01:2,drink_01:1,pantry_07:3,ammo_01:12,ranged_01:1,tools_04:1},
   profile:{call:'Игрок '+i,role:i%2?'medic':'mechanic',look:{hair:0,body:1,skin:0,beard:1,shirt:2,pants:2}},
   clothing:{head:0,torso:2,legs:2,gloves:1,boots:2},carry:{hands:0,massG:12000,comfortG:16000},gun:'ranged_01',ammo:7,chamber:true}
 }
 const mobs=Array.from({length:120},(_,i)=>{
  const c=cohort(i,scatter)
  return {x:c.x+((i*17)%90)-45+t*.03,y:c.y+((i*31)%90)-45+t*.01,level:i%7===0?1:0,
   hp:100,cool:0,uid:'z'+i,form:['ordinary','heavy','crawling','runner','screamer'][i%5],
   arms:[0,0],legs:[0,0],stagger:0}
 })
 const w={t,region:'fixture',version:20,players,mobs,sites:Array.from({length:5},(_,i)=>({id:'s'+i,x:500+i*50,y:500,open:false,empty:false})),
  geo:{id:'fixture',changes:{},blocked:[],interiors:1},campaign:{carrier:'',supplies:0},dead:[],offers:[],settlement:{debt:0},noise:{x:0,y:0,end:0}}
 return {w,viewers}
}
function run(count,scatter,useAoi,compress,ticks=100){
 const snapshots=roomSnapshots(),groups=roomInterests(),sent=new Map()
 let raw=0,wire=0,buildMs=0,deflateMs=0,interestFrames=0,globalFrames=0
 const reader=snapshotReader(()=>{throw Error('unexpected resync')})
 for(let t=1;t<=ticks;t++){
  const {w,viewers}=fixture(count,scatter,t)
  const start=performance.now(),common=JSON.stringify(w).slice(0,-1),snapshot=snapshots.capture(common,t,true,useAoi)
  let views=new Map()
  if(useAoi){
   const selected=interestGroups(snapshot.mobs,viewers)
   views=selected.length?groups.capture(selected,t,snapshot.interestBudget()):new Map()
   if(!selected.length)groups.reset()
  }
  const lines=[]
  for(const viewer of viewers){
   const previous=sent.get(viewer.id),frame=views.get(viewer.id)
   const selected=useAoi?selectInterest(snapshot,previous,frame):{prefix:snapshot.compactFor(previous?.tick)??snapshot.full}
   const packet=selected.prefix+',"events":[],"fires":[],"blood":[],"insights":{},"drops":[],"inputAck":'+t+'}'
   sent.set(viewer.id,{tick:t,group:selected.group})
   lines.push(packet)
   if(selected.group)interestFrames++;else globalFrames++
  }
  buildMs+=performance.now()-start
  for(const line of lines){
   raw+=Buffer.byteLength(line)
   if(compress){const start=performance.now();wire+=deflateRawSync(line).length;deflateMs+=performance.now()-start}
  }
  if(useAoi){
   const packet=JSON.parse(lines[0]),decoded=reader.read(packet)
   assert.ok(decoded)
   assert.deepEqual(decoded.players,JSON.parse(JSON.stringify(w.players)))
   const me=viewers[0]
   const visible=w.mobs.filter(m=>Math.hypot(me.x-m.x,me.y-m.y)<=me.radius)
   assert.ok(visible.every(m=>decoded.mobs.some(z=>z.uid===m.uid)))
  }
 }
 return {raw,wire,buildMs,deflateMs,interestFrames,globalFrames}
}
for(const count of [32,64])for(const scattered of [false,true]){
 run(count,scattered,false,false,20);run(count,scattered,true,false,20)
 const baseline=[],current=[]
 for(let i=0;i<3;i++){
  if(i%2){current.push(run(count,scattered,true,i===1,90));baseline.push(run(count,scattered,false,i===1,90))}
  else{baseline.push(run(count,scattered,false,false,90));current.push(run(count,scattered,true,false,90))}
 }
 if(scattered){
  assert.ok(current.every((r,i)=>r.interestFrames>0&&r.raw<baseline[i].raw*.80),'scattered fixture must actually reduce raw traffic')
  assert.ok(current[1].wire<baseline[1].wire*.80,'scattered compressed traffic must actually improve')
 }else{
  assert.ok(current.every((r,i)=>r.interestFrames===0&&r.raw===baseline[i].raw),'dense fixture must retain byte-identical global mode')
  assert.equal(current[1].wire,baseline[1].wire)
 }
 console.log(JSON.stringify({count,scattered,baseline,current}))
}
