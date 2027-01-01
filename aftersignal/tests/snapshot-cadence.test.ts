import test from 'node:test'
import assert from 'node:assert/strict'
import {SnapshotCadence,cadenceEnterPeers,cadenceEnterSteps,cadenceExitSteps} from '../network/snapshot-cadence.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
test('stable high-load cohorts, bounded skip, immediate accepted urgent/critical/full and small room legacy unchanged',()=>{
 const off=new SnapshotCadence<object>(false),s=new SnapshotCadence<object>(true),peers=Array.from({length:cadenceEnterPeers},()=>({})),legacy={}
 for(const p of peers){s.join(p);off.join(p);s.sent(p,0,'healthy')}
 for(let n=0;n<cadenceEnterSteps-1;n++){s.observe(true);off.observe(true);assert.equal(s.active(),false)}
 s.observe(true);off.observe(true);assert.equal(s.active(),true);assert.equal(off.active(),false);assert.equal(off.has(peers[0]),false)
 const a=peers[0],b=peers[1];for(const p of peers)s.sent(p,1,'healthy')
 // Start balanced stable phases; one missed normal delivery is never more
 // than one tick, and a backpressured peer gets its next opportunity.
 const first=peers.filter(p=>s.allow(p,2,'healthy'));assert.equal(first.length,peers.length/2)
 for(const p of first)s.sent(p,2,'healthy')
 const second=peers.filter(p=>s.allow(p,3,'healthy'));assert.equal(second.length,peers.length/2);assert.ok(first.every(p=>!second.includes(p)))
 for(const p of second)s.sent(p,3,'healthy')
 const skipped=first[0];assert.equal(s.allow(skipped,3,'healthy'),false)
 s.urgent(skipped);assert.equal(s.allow(skipped,3,'healthy'),true);s.sent(skipped,3,'healthy');assert.equal(s.allow(skipped,3,'healthy'),false)
 assert.equal(s.allow(b,4,'hurt'),true);assert.equal(s.allow(b,4,'healthy',true),true)
 assert.equal(s.allow(legacy,4,'healthy'),true)
 assert.equal(s.allow(a,6,'healthy'),true)
 for(let n=0;n<cadenceExitSteps-1;n++)s.observe(false);assert.equal(s.active(),true)
 s.observe(false);assert.equal(s.active(),false)
 for(const p of peers.slice(7))s.leave(p);s.observe(true);assert.equal(s.active(),false);assert.equal(s.allow(peers[15],7,'healthy'),true)
})
test('actual existing RFC6902 baseline and retained private events decode exactly across staggered ticks',()=>{
 const s=new SnapshotCadence<object>(true),peers=Array.from({length:16},()=>({})),legacy={}
 for(const p of peers)s.join(p)
 for(let i=0;i<cadenceEnterSteps;i++)s.observe(true)
 const snapshots=roomSnapshots(),readers=new Map([...peers,legacy].map(p=>[p,snapshotReader(()=>assert.fail('unexpected refresh'))])),last=new Map<object,number>(),seen=new Map([...peers,legacy].map(p=>[p,new Set<number>()]))
 let sent=0,skips=0
 for(let tick=1;tick<=24;tick++){
  // The actual public JSON shape remains standard. Use sufficiently large
  // shared state to exercise delta rather than a tiny full-only witness.
  const common={t:tick,players:Object.fromEntries(peers.map((_,i)=>['p'+i,{x:tick+i,y:3,profile:'native-'+i}])),mobs:Array.from({length:64},(_,i)=>({uid:'z'+i,x:i+(tick%3)*.1,y:i*2,hp:100,origin:'resident'}))}
  const snapshot=snapshots.capture(JSON.stringify(common).slice(0,-1),tick,true,false,false)!
  const event=tick>=7&&tick<15?[{seq:41,type:'noise',t:7,x:0,y:0}]:[]
  if(tick===7)s.urgent(peers[0])
  for(const p of [...peers,legacy]){
   if(!s.allow(p,tick,'healthy',!last.has(p))){skips++;continue}
   const prefix=snapshot.compactFor(last.get(p))??snapshot.full
   const frame=JSON.parse(prefix+',"events":'+JSON.stringify(event)+',"inputAck":'+tick+'}')
   const decoded=readers.get(p)!.read(frame)!
   assert.deepEqual(decoded,{...common,events:event,inputAck:tick});for(const cue of decoded.events)seen.get(p)!.add(cue.seq)
   last.set(p,tick);s.sent(p,tick,'healthy');sent++
  }
 }
 assert.ok(skips>100&&sent>100)
 for(const p of [...peers,legacy])assert.deepEqual([...seen.get(p)!],[41])
})
