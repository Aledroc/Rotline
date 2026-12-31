import assert from 'node:assert/strict'
import {test} from 'node:test'
import {quickWheelFixture} from './quick-wheel-fixture.ts'
import {quickOptions,quickIdentity} from '../hud/quick-actions.ts'
import {view} from '../inventory/access.ts'
import {beginInventory,advanceInventory} from '../inventory/commands.ts'
import {action,interaction,matchesPrimaryContext,quickVehicleInteraction} from '../sim.ts'
import {nearVanHood,vanStatus} from '../worldgen/van-resources.ts'
import {verify} from '../inventory/ledger.ts'
import {passengerSeat,inVan} from '../worldgen/van-seats.ts'
import {wheelSegment} from '../hud/vehicle-wheel.ts'
test('quick choices are exact, private, revisioned, no E priority change and no automatic drinking',()=>{
 const {world:w,owner,partner,can,drink}=quickWheelFixture(['owner','partner']),s=w.store!,p=w.players[owner]
 const get=(id:string)=>quickOptions(w,id,view(w,id),nearVanHood(w,w.players[id]))
 assert.equal(quickOptions(w,owner,undefined,false).options.find(o=>o.id==='refuel')?.reason,'Проверяем личные вещи…')
 const before=get(owner),opt=before.options.find(o=>o.id==='refuel')!
 assert.ok(!opt.reason&&opt.action?.kind==='item')
 assert.equal(opt.action.fields.itemId,can.id);assert.equal(opt.action.fields.itemRev,can.rev)
 assert.equal(get(partner).options.find(o=>o.id==='refuel')?.action,undefined)
 assert.equal(s.items[drink.id].fluid?.ml,500)
 const primary=interaction(w,owner);assert.match(primary!.label,/колонк/i)
 const ticket=quickVehicleInteraction(w,owner)!
 assert.ok(matchesPrimaryContext(w,owner,ticket.context));assert.notEqual(ticket.context,primary?.context)
 const request={v:1 as const,type:opt.action.type,commandId:'focused-wheel',inputSeq:1,from:opt.action.from,...opt.action.fields}
 assert.equal(beginInventory(w,owner,request),undefined)
 w.t=p.packing!.until;assert.equal(advanceInventory(w,owner,false)?.code,'OK')
 assert.equal(s.items[can.id].fluid?.ml,500);assert.equal(s.van.fuel,11000);assert.equal(s.items[drink.id].fluid?.ml,500)
 w.vehicleStatus=vanStatus(w)
 assert.notEqual(quickIdentity(get(owner).options.find(o=>o.id==='refuel')!),quickIdentity(opt))
 assert.ok(action(w,owner,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,ticket.context)!==false)
 assert.equal(passengerSeat(w,owner),1);assert.equal(w.driver,'')
 assert.equal(matchesPrimaryContext(w,owner,ticket.context),false)
 const exit=quickVehicleInteraction(w,owner)!;assert.ok(matchesPrimaryContext(w,owner,exit.context))
 action(w,owner,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,exit.context);assert.ok(!inVan(w,owner));assert.equal(w.driver,'')
 assert.ok(verify(s))
 assert.equal(new Set(Array.from({length:6},(_,i)=>wheelSegment(i,6).d)).size,6)
 console.log('Private exact canister and stale identity, legacy E priority maintained at real mapped fuel station, explicit current vehicle seat/exit token, no automatic drinking.')
})
