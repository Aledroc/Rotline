import test from 'node:test'
import assert from 'node:assert/strict'
import {vehicleSteering} from '../worldgen/vehicle-steering-art.ts'
import {vehicleTreads,rearContact,treadCapacity,treadLife,type TreadPose} from '../worldgen/vehicle-treads.ts'
const base:TreadPose={key:'van',x:200,y:300,yaw:0,speed:5,level:0,deck:0,driver:'driver',maxSpeed:12,tyre:{axle:-1.47,side:.91,width:.24}}
const at=(x:number,change:Partial<TreadPose>={}):TreadPose=>({...base,x,...change})
test('Native rear axle traces follow actual confirmed travel, have native width, and do not grow when stopped',()=>{
 const s=vehicleSteering(),t=vehicleTreads(),wet=()=>'wet' as const
 t.update(s,[base],1,wet);t.update(s,[at(200.25)],2,wet);assert.equal(t.size(),0)
 t.update(s,[at(200.50)],3,wet);assert.equal(t.size(),2)
 const marks=t.inspect();assert.deepEqual(marks.map(m=>m.a),[rearContact(base,-1),rearContact(base,1)])
 assert.deepEqual(marks.map(m=>m.b),[rearContact(at(200.50),-1),rearContact(at(200.50),1)])
 assert.ok(marks.every(m=>m.width===base.tyre.width&&m.style==='wet'&&m.tick===3))
 t.update(s,[at(200.5)],3,wet);assert.equal(t.size(),2,'duplicate native tick must not repeat marks')
 for(let tick=4;tick<20;tick++)t.update(s,[at(200.5,{speed:0})],tick,wet)
 assert.deepEqual(t.inspect(),marks,'parked mark positions never recomputed or added')
 t.suspend(3+treadLife.wet);assert.equal(t.size(),0,'actual tick expiry even with map open')
})
test('Reverse, substrate boundaries, teleport, driver handoff, raised deck and no dry hard surface',()=>{
 const s=vehicleSteering(),t=vehicleTreads(),mud=()=>'mud' as const
 t.update(s,[at(200,{speed:-5})],1,mud);t.update(s,[at(199.75,{speed:-5})],2,mud);t.update(s,[at(199.5,{speed:-5})],3,mud)
 assert.equal(t.size(),2);assert.ok(t.inspect().every(m=>m.a.x>m.b.x),'reverse trail follows actual rear wheel')
 t.reset();s.reset();const path=(p:TreadPose,tick:number)=>t.update(s,[p],tick,q=>q.x<199?'wet':'mud')
 path(base,1);path(at(200.25),2);path(at(200.5),3);assert.equal(t.size(),0,'straddling surface boundary must not bridge it')
 const update=(p:TreadPose,tick:number)=>t.update(s,[p],tick,mud)
 update(at(300),4);assert.equal(t.size(),0,'teleport')
 update(at(300.25,{driver:'other'}),5);update(at(300.5,{driver:'other',deck:1}),6);update(at(300.75,{driver:'other',deck:1}),7);update(at(301,{driver:'other',deck:1}),8);assert.equal(t.size(),0,'handoff and elevated bridge')
 update(at(301.25,{driver:'other',level:1}),9);update(at(301.5,{driver:'other',level:1}),10);assert.equal(t.size(),0,'upper floor')
 t.reset();s.reset();t.update(s,[base],1,()=>undefined);t.update(s,[at(200.25)],2,()=>undefined);t.update(s,[at(200.5)],3,()=>undefined);assert.equal(t.size(),0,'dry paved/water is explicitly no surface')
})
test('Long real movement from many independent clients is globally bounded by a fixed ring and expiry',()=>{
 const s=vehicleSteering(),t=vehicleTreads(),snow=()=>'snow' as const
 const moved=(tick:number)=>Array.from({length:32},(_,i)=>at(200+tick*.25,{key:'v'+i,y:300+i*4,driver:'p'+i}))
 for(let tick=1;tick<=120;tick++){t.update(s,moved(tick),tick,snow);assert.ok(t.size()<=treadCapacity)}
 assert.equal(t.size(),treadCapacity);assert.ok(t.inspect().every(m=>m.tick>=104&&m.style==='snow'))
 const latest=t.inspect().map(m=>m.tick);t.update(s,[],600,snow);assert.equal(t.size(),0);assert.ok(latest.every(tick=>600-tick>=treadLife.snow))
})
