import assert from 'node:assert/strict'
import test from 'node:test'
import {pharmacyFridgeFixture} from './pharmacy-fridge-fixture.ts'
import {mountColdPower,switchColdPower,removeColdPower,coldPowerRoot,localColdRunning,ordinaryFridge} from '../inventory/refrigerator.ts'
import {materialize,fixtureLid} from '../interiors/supplies.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {children,touch,verify} from '../inventory/ledger.ts'
import {decay,lifeOf} from '../inventory/climate.ts'
import {restore} from '../persistence.ts'
const eq=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-5,`${a} ≠ ${b}`)
test('Actual keyed clinical storage: reuse finite same fridge power, original locked stock and elapsed cold, no campaign or medical effect change',()=>{
 const {world:w,scene,f,fridge,key,block,control,owner,partner,expected}=pharmacyFridgeFixture(['a','b']),s=w.store!
 assert.ok(!ordinaryFridge(w,f,fridge));assert.ok(mountColdPower(w,owner,fridge.id));assert.ok(!s.searched[fridge.id]&&!s.refrigerators?.[fridge.id]);assert.deepEqual(materialize(w,f,fridge),[])
 const denied=roomOptions(w,partner).find(x=>x.subject===fridge.id&&x.op==='unlock')!;assert.ok(denied.reason);assert.ok(!roomOptions(w,partner).some(x=>x.subject===fridge.id&&x.op==='mount-cold'))
 const open=roomOptions(w,owner).find(x=>x.subject===fridge.id&&x.op==='unlock')!;assert.ok(open&&!open.reason);assert.ok(useRoom(w,owner,exactIntentOf(open)));w.t=w.players[owner].job!.until;workRoom(w,owner,false)
 assert.ok(w.geo!.changes[fridge.id].unlocked&&ordinaryFridge(w,f,fridge));assert.ok(s.items[key.id]&&s.items[key.id].keyOwner===fridge.key)
 const roots=materialize(w,f,fridge),physical=roots.flatMap(r=>children(s,r)),sample=physical.find(v=>v.definitionId==='clinic_12')!
 assert.ok(sample&&!sample.bound);assert.deepEqual(physical.map(v=>[v.definitionId,v.count]),expected.map(v=>[v.id,v.count]));assert.ok(roots.every(r=>r.kind==='fridge'&&r.profile==='cold_store'))
 assert.ok(sample.tempC===20&&sample.warm>0);const initial={born:sample.born,warm:sample.warm,aged:sample.aged,id:sample.id,expiry:lifeOf(sample),count:sample.count},stock=physical.map(v=>v.id),root=roots[0]
 fixtureLid(w,fridge,false);block.charge=150;touch(s,block)
 assert.equal(mountColdPower(w,owner,fridge.id),'');assert.equal(sample.warm,initial.warm);assert.equal(block.parent,coldPowerRoot(fridge.id));assert.ok(mountColdPower(w,partner,fridge.id));assert.equal(switchColdPower(w,owner,fridge.id,true),'');assert.ok(localColdRunning(w,fridge.id)&&!w.power&&!w.fridge)
 w.t+=3000;decay(w);eq(block.charge,150-48/.9);eq(sample.warm,initial.warm+600);assert.equal(sample.tempC,4);assert.ok(control.tempC===20&&control.warm>=3000)
 fixtureLid(w,fridge,true);const remaining=block.charge;w.t+=3000;decay(w);eq(block.charge,remaining-72/.9);assert.equal(sample.tempC,4);assert.ok(!w.power&&!w.fridge)
 fixtureLid(w,fridge,false);const charge=block.charge,rate=48/(3000*.9),powered=Math.floor(charge/rate+1e-9),before=sample.warm
 w.t+=powered+6000+1000;decay(w);assert.equal(block.charge,0);assert.ok(!localColdRunning(w,fridge.id));assert.equal(sample.tempC,20);eq(sample.warm,before+(powered+6000)*.2+1000)
 assert.equal(sample.born,initial.born);assert.equal(sample.count,initial.count);assert.equal(lifeOf(sample),initial.expiry);assert.deepEqual(roots.flatMap(r=>r.contents),stock);assert.equal(sample.aged,w.t);assert.equal(sample.parent,root.id)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene),ss=saved.store!;saved.players[owner].online=true;assert.ok(verify(ss));assert.deepEqual(ss.searched[fridge.id],roots.map(r=>r.id));assert.equal(ss.items[sample.id].warm,sample.warm);assert.equal(ss.items[block.id].charge,0);assert.equal(ss.items[block.id].parent,coldPowerRoot(fridge.id));assert.equal(ss.items[key.id].keyOwner,fridge.key)
 assert.ok(switchColdPower(saved,owner,fridge.id,true));assert.equal(removeColdPower(saved,owner,fridge.id),'');assert.equal(ss.roots[ss.items[block.id].parent].kind,'ground');assert.equal(ss.items[sample.id].parent,root.id);assert.ok(verify(ss));assert.ok(!saved.power&&!saved.fridge)
 console.log('ROTLINE_REAL_PHARMACY_COLD '+JSON.stringify({plan:f.id,fixture:fridge.id,stock,key:key.id,lockedDenied:true,initial,closedWatts:48,openWatts:72,afterExhaustion:{temp:sample.tempC,warm:sample.warm,charge:block.charge,powered},actualSameStock:true,noCampaignPower:true,restart:true,sameBlock:block.id}))
})
