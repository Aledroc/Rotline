import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {brakeFixture} from './van-brake-fixture.ts'
import {adjacent,reachables,search,view} from '../inventory/access.ts'
import {beginInventory,byCommand,ref} from '../inventory/commands.ts'
import {canReachVehicleBay,closeVehicleBay} from '../inventory/van-cargo.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {vanStatus} from '../worldgen/van-resources.ts'
import {interaction} from '../sim.ts'
import {grant} from '../inventory/actors.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import type {Request} from '../inventory/model.ts'
import {quickOptions} from '../hud/quick-actions.ts'
function fixture(){
 const r=ward(2),{w,s,p,q}=r
 s.items[s.equipment.auto_01].charge=80;w.fixed=true
 const f=brakeFixture(w,scene,'p'),van=w.sites[1]
 Object.assign(van,f.at(8),{yaw:f.yaw,speed:0})
 Object.assign(p,f.at(5.12));Object.assign(q,f.at(8,1.55))
 return {...r,f,van,trunk:s.roots['van/trunk'],glove:s.roots['van/glove']}
}
test('Rear cargo and side glove are disjoint on the actual oriented hull, unsearched cargo is private, correct deck/standing reach required',()=>{
 const {w,s,p,q,f,trunk,glove}=fixture()
 assert.ok(canReachVehicleBay(w,'p',trunk.id));assert.ok(!canReachVehicleBay(w,'p',glove.id))
 assert.ok(canReachVehicleBay(w,'q',glove.id));assert.ok(!canReachVehicleBay(w,'q',trunk.id))
 assert.equal(interaction(w,'p')?.label,'Багажник · грузовой отсек')
 assert.ok(adjacent(w,'p').contacts.some(c=>c.id===trunk.id))
 assert.ok(!adjacent(w,'q').contacts.some(c=>c.id===trunk.id))
 assert.equal(quickOptions(w,'p',view(w,'p'),false).options.find(o=>o.id==='cargo')?.label,'Багажник')
 assert.equal(quickOptions(w,'q',view(w,'q'),false).options.find(o=>o.id==='cargo')?.label,'Бардачок')
 const cmd:Request={type:'Search',v:1,commandId:'cargo-1',inputSeq:1,from:ref(trunk),option:'0'}
 assert.equal(search(w,'q',cmd),'NO_ACCESS')
 assert.equal(beginInventory(w,'q',cmd)?.code,'NO_ACCESS')
 assert.equal(search(w,'p',cmd),'')
 assert.ok(vanStatus(w)?.cargoOpen);assert.ok(trunk.opened);assert.ok(trunk.open);assert.equal(trunk.capacityMl,540000);assert.equal(trunk.maxLoadG,500000)
 assert.ok(reachables(w,'p').allowed.has(trunk.id));assert.ok(!reachables(w,'q').allowed.has(trunk.id))
 Object.assign(p,f.at(10.9));assert.ok(!canReachVehicleBay(w,'p',trunk.id));assert.ok(!canReachVehicleBay(w,'p',glove.id))
 Object.assign(p,f.at(5.12),{level:1});assert.ok(!canReachVehicleBay(w,'p',trunk.id))
 Object.assign(p,f.at(5.12),{level:0});closeVehicleBay(w,trunk.id);assert.ok(!trunk.open);assert.ok(trunk.opened);assert.equal(vanStatus(w)?.cargoOpen,undefined)
 assert.ok(verify(s))
})
test('Actual cargo transfer persists, boarding closes lid and revokes in-flight stale transfer from rear without item duplication',()=>{
 const {w,s,p,q,run,f,van,trunk}=fixture(),item=grant(w,'p','salvage_11'),reserve=grant(w,'p','salvage_12')
 assert.equal(search(w,'p',{v:1,type:'Search',inputSeq:1,commandId:'open',from:ref(trunk),option:'0'}),'')
 const transfer=(v:typeof item,seq:number):Request=>({v:1,type:'MoveItem',commandId:'transfer-'+seq,inputSeq:seq,from:ref(s.roots[v.parent]??s.items[v.parent]),to:ref(trunk),itemId:v.id,itemRev:v.rev,count:1})
 beginInventory(w,'p',transfer(item,3));run(70)
 assert.equal(byCommand(s,'p','transfer-3')?.code,'OK');assert.ok(trunk.contents.includes(item.id))
 const stock=trunk.contents.slice(),saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.store!.roots[trunk.id].open,true);assert.deepEqual(saved.store!.roots[trunk.id].contents,stock)
 beginInventory(w,'p',transfer(reserve,4));assert.ok(w.players.p.packing)
 assert.ok(boardVan(w,'q'));assert.equal(trunk.open,false);assert.ok(!vanStatus(w)?.cargoOpen)
 run(70);assert.notEqual(byCommand(s,'p','transfer-4')?.code,'OK');assert.equal(rootOf(s,reserve).owner,'p')
 assert.deepEqual(trunk.contents,stock);assert.ok(!reachables(w,'p').allowed.has(trunk.id));assert.ok(leaveVan(w,'q'))
 const open:Request={v:1,type:'Search',inputSeq:5,commandId:'reopen',from:ref(trunk),option:'0'}
 assert.equal(search(w,'p',open),'');assert.deepEqual(trunk.contents,stock)
 assert.ok(verify(s))
})
