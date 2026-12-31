import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'
import {stepRoom,interaction,type Input} from '../sim.ts'
import {wheelAt,syncWheelCondition} from '../worldgen/van-wheels.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {burnVanFuel,vanSpeedLimit,vanStatus} from '../worldgen/van-resources.ts'
import {grant} from '../inventory/actors.ts'
import {fluid,touch,verify} from '../inventory/ledger.ts'
import {garage} from '../inventory/service.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
test('Actual van consumes integer fuel plus saved remainder, stops at empty, and real physical shared refuel resumes',()=>{
 const {w,p,q}=ward(2);vanFixture(w,scene,'p','q');const s=w.store!,van=w.sites[1];s.van.fuel=3
 const gas=grant(w,'q','garage_07');gas.fluid=fluid('garage_08',1000);touch(s,gas)
 assert.ok(boardVan(w,'p'));const inputs=new Map<string,Input>([['p',{x:1,y:1,run:false,slow:false}],['q',{x:0,y:0,run:false,slow:false}]])
 let i=0;while(s.van.fuel>0&&i++<1000)stepRoom(w,inputs)
 assert.equal(s.van.fuel,0);assert.equal(van.speed,0);assert.equal(w.driver,'p');const stop={x:van.x,y:van.y};for(let n=0;n<20;n++)stepRoom(w,inputs);assert.deepEqual({x:van.x,y:van.y},stop)
 assert.ok(leaveVan(w,'p'));assert.ok(!boardVan(w,'p'));assert.match(interaction(w,'p')?.label??'',/Нет топлива/)
 Object.assign(q,p);assert.equal(garage(w,'q',gas),'');assert.equal(s.van.fuel,1000);assert.equal(gas.fluid,undefined);assert.ok(boardVan(w,'p'))
 for(let n=0;n<30;n++)stepRoom(w,inputs);assert.ok(s.van.fuel<1000);assert.ok(verify(s))
 const frame=JSON.parse(commonFrame(w)+'}');assert.deepEqual(frame.vehicleStatus,JSON.parse(JSON.stringify(vanStatus(w))));assert.ok(!Object.hasOwn(frame.vehicleStatus,'id'))
 const back=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(back.store!.van.fuel,s.van.fuel);assert.equal(back.store!.van.fuelRemainder,s.van.fuelRemainder);assert.equal(back.sites[1].speed,0)
})
test('Idle only for active driver, imported saves without fraction work, worn tyre and deficient fluid limit existing driving',()=>{
 const {w}=ward(),s=w.store!;w.fixed=true;s.van.fuel=10
 for(let n=0;n<100;n++)burnVanFuel(w,0,20);assert.equal(s.van.fuel,10)
 w.driver='p';for(let n=0;n<200;n++)burnVanFuel(w,0,20);assert.equal(s.van.fuel,8)
 const tyre=wheelAt(s,'fl')!;tyre.durability=10;syncWheelCondition(s);assert.ok(vanSpeedLimit(w,12)<12);s.van.oil=200;assert.ok(vanSpeedLimit(w,12)<5);assert.equal(vanStatus(w)?.lowFluids,true)
})
