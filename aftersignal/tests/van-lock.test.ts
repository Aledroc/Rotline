import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {move,inside,verify,rootOf} from '../inventory/ledger.ts'
import {personal,refresh,grant,ground} from '../inventory/actors.ts'
import {setVanLock,lockGeneration,vanLocked,physicalVanKey,projectedVanKey} from '../inventory/van-lock.ts'
import {view,search} from '../inventory/access.ts'
import {canOpenVanWorkshop} from '../inventory/van-workshop-view.ts'
import {boardVan} from '../worldgen/van-control.ts'
import {damageVanWindow,toggleVanWindow} from '../worldgen/van-windows.ts'
import {restoreInventory} from '../inventory/state.ts'
import {garage} from '../inventory/service.ts'
import {interaction} from '../sim.ts'

test('Physical key follows owner; locked cargo, cabin and hood deny access, stale commands fail; exterior window damage enables only an explicit game recovery',()=>{
 const {w,s,p,q}=ward(2)
 w.fixed=true;s.items[s.equipment.auto_01].charge=80
 const f=brakeFixture(w,scene,'p')
 Object.assign(p,f.at(.72,1.55));Object.assign(q,f.at(-2.85,0))
 const key=inside(s,s.roots['site/0']).find(v=>v.definitionId==='pocket_02')!
 assert.equal(key.keyOwner,'van');assert.equal(move(s,key,personal(s,'p','pocket')).code,'');refresh(w,'p')
 assert.ok(projectedVanKey(w,'p'));assert.ok(physicalVanKey(s,'p',key));assert.ok(!physicalVanKey(s,'q',key))
 assert.equal(search(w,'q',{type:'Search',from:{id:'van/trunk',rev:s.roots['van/trunk'].rev}} as never),'')
 const before=s.roots['van/trunk'].rev
 assert.equal(setVanLock(w,'p','lock',0),'')
 assert.ok(vanLocked(w));assert.equal(lockGeneration(w),1)
 assert.ok(!s.roots['van/trunk'].open);assert.ok(!view(w,'q').roots.some(r=>r.id==='van/trunk'))
 assert.match(view(w,'q').contacts.find(c=>c.id==='van/trunk')!.reason!,/заперт/)
 assert.equal(search(w,'q',{type:'Search',from:{id:'van/trunk',rev:before}} as never),'STALE_CONTAINER')
 assert.equal(search(w,'q',{type:'Search',from:{id:'van/trunk',rev:s.roots['van/trunk'].rev}} as never),'NO_ACCESS')
 Object.assign(q,f.at(.72,-1.55))
 assert.ok(!boardVan(w,'q'));assert.match(interaction(w,'q')?.label??'',/заперт/)
 assert.match(setVanLock(w,'q','unlock',1),/ключ/)
 assert.equal(setVanLock(w,'p','unlock',0),'STALE_CONTAINER')
 Object.assign(q,f.at(2.85,0));assert.ok(!canOpenVanWorkshop(w,'q'))
 const battery=grant(w,'q','auto_01');assert.match(garage(w,'q',battery)??'',/заперт/)
 Object.assign(q,f.at(.72,-1.55))
 assert.ok(!toggleVanWindow(w,'right'));assert.ok(damageVanWindow(w,'right',100))
 assert.ok(vanLocked(w));assert.equal(setVanLock(w,'q','breach',1),'')
 assert.ok(!vanLocked(w));assert.equal(lockGeneration(w),2)
 assert.equal(setVanLock(w,'p','lock',2),'')
 // An explicit transfer of the same key revokes old owner's capability.
 assert.equal(move(s,key,personal(s,'q','pocket')).code,'');refresh(w,'p');refresh(w,'q')
 assert.ok(!projectedVanKey(w,'p'));assert.ok(projectedVanKey(w,'q'));assert.ok(!physicalVanKey(s,'p',key))
 assert.match(setVanLock(w,'p','unlock',3),/ключ/)
 assert.equal(setVanLock(w,'q','unlock',3,key),'')
 assert.ok(!vanLocked(w));assert.equal(lockGeneration(w),4)
 assert.equal(rootOf(s,key).owner,'q')
 assert.equal(setVanLock(w,'q','lock',4),'')
 const saved=JSON.parse(JSON.stringify(w));restoreInventory(saved);assert.ok(vanLocked(saved));assert.equal(lockGeneration(saved),5);assert.ok(verify(saved.store!))
 assert.equal(saved.store!.items[key.id].keyOwner,'van')
 const old=JSON.parse(JSON.stringify(w));delete old.store.van.locked;delete old.store.van.lockGeneration;restoreInventory(old);assert.ok(!vanLocked(old));assert.equal(lockGeneration(old),0)
})
