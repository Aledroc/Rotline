import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,hero} from '../sim.ts'
import {contactCacheLimit,contactVoiceBudget,texture} from '../sound/contact.ts'
import {foleyKinds,renderFoley} from '../sound/foley.ts'
import {engineSamples,infectedFoley,engineRunning,engineTransition} from '../sound/scene-sfx.ts'
import type {Cue} from '../sound/events.ts'

test('Native Foley: all kinds finite/distinct, bounded buffers and loop seam, real action dispatch',()=>{
 const fingerprints=new Set<string>()
 for(const kind of foleyKinds){
  const a=renderFoley(kind,0,32000),b=renderFoley(kind,1,32000)
  const peak=a.reduce((n,x)=>Math.max(n,Math.abs(x)),0)
  assert.ok(peak>.005&&peak<=.9,kind+' peak '+peak);assert.ok(a.every(Number.isFinite));assert.ok(Math.abs(a.at(-1)!)<.002)
  assert.notDeepEqual(a,b);fingerprints.add(a.length+':'+Array.from(a.slice(200,206)).join(','))
 }
 assert.equal(fingerprints.size,foleyKinds.length)
 const cue={x:0,y:0,t:0,seq:1,type:'use'}
 const actions={open:'doorOpen',close:'doorClose',unlock:'lock','window-open':'windowOpen','window-close':'windowClose','board-window':'board','remove-window-boards':'woodPull',Search:'rummage',Drop:'drop',Retrieve:'pickup',sew:'stitch',boil:'boil',cook:'cook',eat:'eat',drink:'water',dress:'heal','generator-start':'motorStart','generator-stop':'motorStop','generator-service':'tool'}
 for(const [action,kind] of Object.entries(actions))assert.equal(texture({...cue,action}),kind)
 const motor=engineSamples(24000);assert.ok(motor.every(Number.isFinite));assert.ok(motor.some(x=>Math.abs(x)>.15));assert.ok(Math.abs(motor[0]-motor.at(-1)!)<.04)
 assert.equal(contactVoiceBudget+1+1+4+2,32);assert.equal(contactCacheLimit,72)
})
test('Snapshot Foley: movement not culling, crawl distinction, stationary vocal, strict nearby budget',()=>{
 const w=fresh();w.players['p']=hero('mechanic');Object.assign(w.players.p,{x:930,y:910});const emitted:Cue[]=[]
 const f=infectedFoley((_w,_id,_a,e)=>emitted.push(e))
 w.mobs=Array.from({length:30},(_,i)=>({x:932+i*.1,y:910,uid:'mob-'+i,hp:100,cool:0,form:i%2?'ordinary':'crawling'}))
 f.update(w,'p',0,0);assert.equal(f.tracked(),12);assert.equal(emitted.length,0)
 for(const m of w.mobs)m.y+=.8
 f.update(w,'p',0,100);assert.equal(emitted.length,2);assert.deepEqual(new Set(emitted.map(e=>e.type)),new Set(['zdrag','zstep']))
 f.update(w,'p',0,200);assert.equal(emitted.length,2)
 for(const m of w.mobs)m.y+=3;f.update(w,'p',0,300);assert.equal(emitted.length,2)
 for(let t=400;t<4200;t+=100)f.update(w,'p',0,t)
 assert.ok(emitted.some(e=>e.type==='zgroan'));assert.ok(emitted.slice(2).every(e=>e.type==='zgroan'))
 w.mobs=[];f.update(w,'p',0,4300);assert.equal(f.tracked(),0)
})

test('engine audio follows authoritative heat lock even with driver still seated',()=>{
 const w=fresh();w.driver='p';w.fixed=true;w.vehicleStatus={fuelMl:500,oilMl:700,coolantMl:100,service:100,low:false,lowFluids:true}
 assert.equal(engineRunning(w),true);assert.equal(engineTransition(false,w),'motorStart')
 w.vehicleStatus.heatLocked=true
 assert.equal(engineRunning(w),false);assert.equal(engineTransition(true,w),'motorStall');assert.equal(engineTransition(false,w),undefined)
 delete w.vehicleStatus.heatLocked;w.vehicleStatus.electricalLocked=true
 assert.equal(engineRunning(w),false);assert.equal(engineTransition(true,w),'motorStall')
 delete w.vehicleStatus.electricalLocked;w.driver=''
 assert.equal(engineTransition(true,w),'motorStop')
})
