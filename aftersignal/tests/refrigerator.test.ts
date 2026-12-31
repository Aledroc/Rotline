import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fridgeFixture} from './refrigerator-fixture.ts'
import {mountColdPower,switchColdPower,removeColdPower,coldPowerRoot,localColdRunning} from '../inventory/refrigerator.ts'
import {move,touch,verify} from '../inventory/ledger.ts'
import {ageStock,decay} from '../inventory/climate.ts'
import {fixtureLid} from '../interiors/supplies.ts'
test('actual ordinary household refrigerator: finite same block, exact elapsed power/open-lid, freshness never resets, removal',()=>{
 const {world:w,fridge,root,block,food,control,owner,partner}=fridgeFixture(['owner','partner']),s=w.store!
 // A warm prior interval is retained, not retroactively chilled.
 root.opened=true;root.open=false;root.cold=0
 assert.equal(move(s,food,root,1).code,'')
 w.t=100;decay(w)
 const past=food.warm;assert.equal(past,100)
 block.charge=150;touch(s,block)
 assert.equal(mountColdPower(w,owner,fridge.id),'')
 assert.equal(food.warm,past)
 assert.equal(block.parent,coldPowerRoot(fridge.id))
 assert.notEqual(mountColdPower(w,partner,fridge.id),'')
 assert.equal(switchColdPower(w,owner,fridge.id,true),'')
 assert.ok(localColdRunning(w,fridge.id));assert.ok(!w.power)
 w.t+=3000;decay(w)
 assert.ok(Math.abs(block.charge-(150-48/.9))<1e-6)
 assert.ok(Math.abs(food.warm-(past+3000*.2))<1e-6);assert.equal(food.tempC,4)
 assert.ok(control.warm>food.warm)
 fixtureLid(w,fridge,true)
 const prior=block.charge
 w.t+=3000;decay(w)
 assert.ok(Math.abs(block.charge-(prior-72/.9))<1e-6)
 assert.equal(food.tempC,4)
 // Exhaust the last available charge during a coarse elapsed interval;
 // remaining time is cold only while the existing open residual lasts.
 fixtureLid(w,fridge,false)
 const charge=block.charge,rate=48/(3000*.9),powered=Math.floor(charge/rate+1e-9),before=food.warm
 w.t+=powered+6000+1000;decay(w)
 assert.equal(block.charge,0);assert.ok(!block.active&&!localColdRunning(w,fridge.id));assert.equal(food.tempC,20)
 assert.ok(Math.abs(food.warm-(before+(powered+6000)*.2+1000))<1e-5)
 assert.equal(food.aged,w.t);assert.equal(w.geo!.changes[fridge.id].coldPower?.on,false)
 const saved=JSON.parse(JSON.stringify(w));assert.equal(saved.store.items[block.id].charge,0);assert.equal(saved.store.items[food.id].warm,food.warm)
 assert.ok(verify(saved.store));assert.notEqual(switchColdPower(w,owner,fridge.id,true),'')
 assert.equal(removeColdPower(w,owner,fridge.id),'')
 assert.equal(s.items[block.id].charge,0);assert.equal(s.roots[s.items[block.id].parent].kind,'ground');assert.equal(s.items[food.id].parent,root.id)
 assert.ok(verify(s));assert.equal(w.geo!.changes[fridge.id].coldPower,undefined)
 console.log('Actual OSM home fridge: warm history conserved, closed 48W/open 72W exact finite charge, cutoff+residual+ambient windows exact, exhausted original block reclaimable, food ID preserved.')
})
