import test from 'node:test'
import assert from 'node:assert/strict'
import {visualHistory,remoteDelayMs,localDelayMs,maxExtrapolationMs,type VisualEntity,type VisualPoint} from '../network/visual-history.ts'
const close=(a:number,b:number)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`)
const point=(x:number,y=0,level=0):VisualPoint=>({x,y,level})
const entry=(entity:VisualPoint,key='z',local=false,extra:Partial<VisualEntity>={}):VisualEntity=>({key,entity,local,kind:'walk',identity:'life1',maxSpeed:6,...extra})
const can=()=>true
test('20 Hz authority to 60 Hz render: delayed remote, shorter confirmed local and cyclic pose',()=>{
 const h=visualHistory();let remote=point(0),local=point(0)
 for(let tick=0;tick<=3;tick++){
  remote=Object.freeze(point(.3*tick));local=Object.freeze(point(.3*tick))
  const motion=Object.freeze({yaw:tick===2?Math.PI-.1:-Math.PI+.1,step:tick===2?.95:.05,pace:6,crouch:0})
  h.capture([entry(remote,'r',false,{motion}),entry(local,'me',true,{motion})],tick*50,'doors0',can)
 }
 assert.equal(remoteDelayMs,100);assert.equal(localDelayMs,35)
 close(h.pose(remote,150).x,.3)
 close(h.pose(remote,175).x,.45)
 close(h.pose(local,150).x,.69)
 close(h.pose(local,185).x,.9)
 close(h.pose(local,999).x,.9)
 const p=h.pose(remote,225).motion!
 assert(Math.abs(Math.abs(p.yaw)-Math.PI)<.13);assert(p.step>.99||p.step<.01)
 close(remote.x,.9);assert.equal(remote.y,0);assert(Object.isFrozen(remote))
 // snap view for direct input and no local prediction from WASD.
 close(h.pose(local,152,true).x,local.x)
})
test('extrapolation geometry gate and 150ms cap; floor, door, teleport and identity hard snaps',()=>{
 const h=visualHistory(),a=point(0),b=point(.15)
 h.capture([entry(a)],0,'door0',can);h.capture([entry(b)],50,'door0',can)
 assert.equal(maxExtrapolationMs,150);close(h.pose(b,300).x,.6);close(h.pose(b,1000).x,.6)
 assert(h.active(250));assert(!h.active(301))
 const c=point(.30);h.capture([entry(c)],100,'door0',(_,__,___,extra)=>!extra)
 close(h.pose(c,1000).x,.30)
 const floor=point(.4,0,1);h.capture([entry(floor)],150,'door0',can);close(h.pose(floor,151).x,.4)
 const door=point(.5,0,1);h.capture([entry(door)],200,'door1',can);close(h.pose(door,201).x,.5)
 const jump=point(100,0,1);h.capture([entry(jump)],250,'door1',can);close(h.pose(jump,251).x,100)
 const next=point(100.1,0,1);h.capture([entry(next,'z',false,{identity:'life2'})],300,'door1',can);close(h.pose(next,301).x,100.1)
 const blocked=point(100.2,0,1);h.capture([entry(blocked,'z',false,{identity:'life2'})],350,'door1',()=>false);close(h.pose(blocked,351).x,100.2)
 h.reset();assert(!h.active(0));close(h.pose(blocked,0).x,blocked.x)
})
test('bounded histories of 64 players and 120 moving mobs; no rAF activity after stop/removal',()=>{
 const h=visualHistory();let items:VisualEntity[]=[]
 for(let i=0;i<36;i++){
  items=Array.from({length:184},(_,j)=>entry(point(j+i*.05,j%7),'a'+j,j===0,{kind:j<64?'walk':'mob'}))
  h.capture(items,i*50,'door0',can)
  for(const time of [i*50,i*50+16,i*50+33])for(const q of items){
   const p=h.pose(q.entity,time);assert(Number.isFinite(p.x+p.y))
  }
 }
 assert(h.active(1800))
 for(let i=36;i<=42;i++){items=items.map(e=>({...e,entity:{...e.entity}}));h.capture(items,i*50,'door0',can)}
 assert(!h.active(2100))
 h.capture([],2150,'door0',can);assert(!h.active(2150))
 for(const q of items)assert.equal(h.pose(q.entity,2200),q.entity)
})

