import test from 'node:test'
import assert from 'node:assert/strict'
import {beginInventory,advanceInventory,ref,stopInventory} from '../inventory/commands.ts'
import {work,salvage} from '../inventory/service.ts'
import {bin,verify,touch,rootOf,move} from '../inventory/ledger.ts'
import {personal,updateCarry} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {cartSpeedFactor} from '../inventory/cart-service.ts'
import {definition} from '../inventory/catalog.ts'
import type {Thing,Request} from '../inventory/model.ts'
import {cartFixture} from './cart-service-fixture.ts'

test('Тележка · резерв донора, отмена и конфликт, реальная запчасть, груз, ресурс и restart',()=>{
 const {world:w,scene,s,p,owner,partner,donor,cart,cargo,tool,fasteners}=cartFixture(['p','q'])
 let seq=0
 const req=(recipe:string,v:Thing):Request=>({type:'Craft',v:1,option:recipe,itemId:v.id,itemRev:v.rev,from:ref(bin(s,v.parent)!),commandId:'cart-'+(++seq),inputSeq:seq})
 const complete=()=>{assert.ok(p.packing);w.t=p.packing.until;return advanceInventory(w,owner,false)!}
 assert.match(work(w,owner,tool,cart)??'',/донорское колесо/);assert.match(salvage(w,owner,donor),/тележку/)
 assert.match(beginInventory(w,owner,req('cartRepair',cart))!.message,/Колесо/)
 assert.equal(beginInventory(w,owner,req('cartDonor',donor)),undefined)
 assert.ok(beginInventory(w,partner,req('cartDonor',donor)))
 stopInventory(w,owner);assert.ok(s.items[donor.id]);assert.equal(tool.durability,100)
 assert.equal(beginInventory(w,owner,req('cartDonor',donor)),undefined)
 const r=complete();assert.equal(r.code,'OK');const wheel=s.items[r.itemId!];assert.equal(wheel.definitionId,'cartpart_01');assert.equal(wheel.durability,82);assert.equal(rootOf(s,wheel).owner,owner);assert.equal(s.items[donor.id],undefined);assert.equal(tool.durability,98)
 assert.equal(beginInventory(w,owner,req('cartRepair',cart)),undefined)
 touch(s,cart);assert.equal(complete().code,'STALE_CONTAINER');assert.equal(cart.durability,30);assert.ok(s.items[wheel.id]);assert.equal(fasteners.count,2)
 assert.equal(beginInventory(w,owner,req('cartRepair',cart)),undefined);stopInventory(w,owner);assert.ok(s.items[wheel.id]);assert.equal(fasteners.count,2)
 assert.equal(beginInventory(w,owner,req('cartRepair',cart)),undefined);const done=complete();assert.equal(done.code,'OK');assert.equal(done.itemId,cart.id);assert.equal(cart.durability,82);assert.equal(s.items[wheel.id],undefined);assert.equal(s.items[fasteners.id],undefined);assert.equal(s.items[cargo.id].parent,cart.id);assert.equal(cargo.count,2);assert.equal(tool.durability,96);assert.ok(verify(s))
 assert.equal(definition(cart.definitionId).detail!.maxLoadG,70000);assert.equal(definition(cart.definitionId).detail!.widthMm,900);assert.equal(definition(cart.definitionId).capacityMl,90000)
 const fixed=cartSpeedFactor(cart.durability);assert.ok(fixed>cartSpeedFactor(30));assert.equal(move(s,cart,personal(s,owner,'body')).code,'');updateCarry(w);assert.equal(p.carry.cartCondition,82)
 const loaded=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.ok(verify(loaded.store!));assert.equal(loaded.store!.items[cart.id].durability,82);assert.equal(loaded.store!.items[cargo.id].parent,cart.id);assert.equal(loaded.store!.items[donor.id],undefined);assert.equal(loaded.store!.items[wheel.id],undefined)
 console.log('CART_REPAIR',JSON.stringify({condition:'30→82',speedFactor:[cartSpeedFactor(30),fixed],tool:tool.durability,cargo:cargo.id,noDonor:!s.items[donor.id],noWheel:!s.items[wheel.id]}))
})
