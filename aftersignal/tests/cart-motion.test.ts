import test from 'node:test'
import assert from 'node:assert/strict'
import {cartMotionFixture} from './cart-motion-fixture.ts'
import {publicFootEligible,localFootKinematics,previewFoot,footCorrectionSafe} from '../network/preview-foot.ts'
import {continuousPrediction,continuousLead} from '../network/continuous-prediction.ts'
import type {MotionPoint} from '../network/local-prediction.ts'
import {moveInScene,ordinaryWalk} from '../worldgen/locomotion.ts'
import {cells,around,distance} from '../worldgen/spatial.ts'
import {traversable} from '../worldgen/scene.ts'
import {move as ledgerMove,rootOf,verify} from '../inventory/ledger.ts'
import {updateCarry,personal} from '../inventory/actors.ts'
const owner='cart-test-owner',peer='cart-test-peer'
test('real loaded worn cart speed, actual wider swept kernel, cold/track/unknown and real blocking route',()=>{
 const {world,scene,fixture,cart,cargo,condition}=cartMotionFixture([owner,peer]),p=world.players[owner],s=world.store!
 // Physical trailer slot, same real ledger placement as the existing
 // pickup action. Native browser performs the actual delayed UseItem.
 const root=personal(s,owner,'body')
 assert.equal(ledgerMove(s,cart,root,cart.count,{internal:true}).code,'')
 updateCarry(world);assert.equal(p.carry.cart,true);assert.equal(p.carry.cartCondition,condition);assert.equal(s.items[cargo.id].parent,cart.id);assert(verify(s))
 const base={...fixture.start},control={...fixture.direction,run:true,slow:false,quiet:false}
 scene.warm=new Set(cells(around(base,12)))
 assert(publicFootEligible(world,owner))
 const kinetic=localFootKinematics(world,owner,control)!;assert(!kinetic.sprint);assert(kinetic.speed>1&&kinetic.speed<2)
 const plain=localFootKinematics(world,owner,{...control,run:false})!;assert.equal(kinetic.speed,plain.speed)
 const authority={...base},predicted=previewFoot(scene,world,base,base,control,50,kinetic.speed,true)!
 moveInScene(scene,world,authority,control,kinetic.speed,false,true)
 assert.deepEqual(predicted,authority,'one full quantum exact original cart motion')
 assert(footCorrectionSafe(scene,world,base,base,predicted,true))
 assert.equal(previewFoot(scene,world,base,base,control,50,kinetic.speed,true)?.track,undefined)
 const cap={...base};let at:MotionPoint=cap
 for(let i=0;i<50;i++){const q=previewFoot(scene,world,base,at,control,50,kinetic.speed,true);if(q)at=q}
 assert(distance(base,at)<=continuousLead+.0001,'bounded speculative cart lead')
 const wall={...fixture.wall},native={...wall};moveInScene(scene,world,native,control,kinetic.speed,false,true)
 const visual=previewFoot(scene,world,wall,wall,control,50,kinetic.speed,true)
 assert(visual&&distance(visual,native)<1e-9,'actual wider native wall/door holds both')
 if(fixture.cartOnly){assert(traversable(scene,world,wall,fixture.footAfter,'walk'));assert(!traversable(scene,world,wall,fixture.footAfter,'cart'));assert(!footCorrectionSafe(scene,world,wall,wall,fixture.footAfter,true))}
 const saved=p.carry.cartCondition;p.carry.cartCondition=undefined;assert(!publicFootEligible(world,owner));p.carry.cartCondition=saved
 p.level=1;assert(!publicFootEligible(world,owner));p.level=0
 p.track={lane:'test',deck:1};assert(!publicFootEligible(world,owner));p.track=undefined
 const geo=world.geo;world.geo=undefined;assert(!publicFootEligible(world,owner));world.geo=geo
 scene.warm.clear();assert.equal(previewFoot(scene,world,base,base,control,50,kinetic.speed,true),undefined)
 assert.equal(rootOf(s,cart).owner,owner);assert.equal(s.items[cargo.id].parent,cart.id)
})
test('actual cart identity change suspends previous control then resumes only fresh acknowledged input',()=>{
 const p=continuousPrediction(),motion={yaw:0,pace:0,step:0,crouch:0},at={x:0,y:0,level:0},held={x:1,y:0,run:false,slow:false,quiet:false}
 const auth=(topology:string,tick:number,ack:number)=>({point:at,tick,ack,serial:1,life:1,topology,eligible:true,motion})
 const step=(v:any,c:any,ms:number)=>({...v,x:v.x+c.x*ms/1000}),safe=()=>true
 p.record(1,held,0);p.accept(auth('foot',1,1),10);assert(p.pose(80,step,safe)!.x>0)
 p.record(2,held,90);p.suspend(100);p.accept(auth('cart:30',2,1),100);assert.equal(p.pose(150,step,safe),undefined)
 // Same cursor/old ACK is insufficient; second real heartbeat after mode
 // change, exact server ACK and cooldown permit fresh cart movement.
 p.record(3,held,210);p.accept(auth('cart:30',3,3),220);assert(p.pose(280,step,safe)!.x>0)
 p.suspend(300);p.accept(auth('foot',4,3),300);assert.equal(p.pose(350,step,safe),undefined)
})
