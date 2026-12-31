import test from 'node:test'
import assert from 'node:assert/strict'
import {ward,scene} from './ward.ts'
import {bodyFixture} from './van-body-fixture.ts'
import {boardVan,driveVan,leaveVan} from '../worldgen/van-control.ts'
import {frontBody,bodySpeedFactor} from '../worldgen/van-body.ts'
import {vanSpeedLimit,vanStatus} from '../worldgen/van-resources.ts'
import {carFits,carObstruction} from '../worldgen/scene.ts'
import {streamState} from '../worldgen/sync.ts'
import {serviceVanFront} from '../inventory/van-body-service.ts'
import {grant,owned} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
function setup(){
 const r=ward(2),{w,s,q}=r
 s.items[s.equipment.auto_01].charge=80;w.fixed=true
 const f=bodyFixture(w,scene,'p');Object.assign(q,f.at(-4,4))
 return {...r,f,van:w.sites[1],rad:s.items[s.equipment.auto_05]}
}
function crash(w:ReturnType<typeof setup>['w'],f:ReturnType<typeof bodyFixture>){
 assert.ok(boardVan(w,'p'))
 let moving=false
 for(let i=0;i<150;i++){
  driveVan(w,'p',f.dir,undefined,12,20)
  if(moving&&!w.sites[1].speed)break
  if(w.sites[1].speed!>3)moving=true
 }
 assert.ok(moving);assert.equal(w.sites[1].speed,0);assert.ok(frontBody(w)<90)
}
test('Real swept solid impact damages front body and radiator once, holding at wall and a stream denial are not damage',()=>{
 const {w,s,f,van,rad}=setup()
 assert.equal(frontBody(w),100);assert.equal(carObstruction(scene,f.at(f.hit),f.dir),'solid')
 crash(w,f)
 const body=frontBody(w),radiator=rad.durability
 assert.ok(body<80&&radiator<100);assert.ok(bodySpeedFactor(w)<1&&vanSpeedLimit(w,12)<12)
 assert.equal(vanStatus(w)?.frontBody,body);assert.ok(carFits(scene,van,f.dir))
 assert.equal(w.events.filter(x=>x.action==='vehicle-impact').length,1)
 for(let i=0;i<50;i++)driveVan(w,'p',f.dir,undefined,12,20)
 assert.equal(frontBody(w),body);assert.equal(rad.durability,radiator);assert.equal(w.events.filter(x=>x.action==='vehicle-impact').length,1)
 Object.assign(van,f.start,{yaw:f.yaw,speed:10,track:undefined});driveVan(w,'p',f.dir,streamState(),12,20)
 assert.equal(van.speed,0);assert.equal(frontBody(w),body);assert.equal(rad.durability,radiator)
 assert.ok(verify(s))
})
test('Parked front repair requires real metal, fasteners, hammer and wrench; fixes partial shell only and survives restart',()=>{
 const {w,s,p,q,f,van,rad}=setup();crash(w,f)
 const damaged=frontBody(w),oldRad=rad.durability
 const metal=grant(w,'p','salvage_11'),fastener=grant(w,'p','salvage_12')
 assert.equal(rootOf(s,metal).owner,'p')
 assert.notEqual(serviceVanFront(w,'p',metal),'')
 Object.assign(van,f.at(f.hit-4.5),{yaw:f.yaw,speed:0,track:undefined})
 assert.ok(leaveVan(w,'p'));Object.assign(p,f.at(f.hit-2,1.45))
 assert.notEqual(serviceVanFront(w,'p',metal),'')
 const hammer=grant(w,'p','tools_01'),key=owned(s,'p','tools_04')[0]??grant(w,'p','tools_04')
 Object.assign(q,p);assert.notEqual(serviceVanFront(w,'q',metal),'')
 s.van.engineTemp=103;assert.match(serviceVanFront(w,'p',metal),/горячий/)
 s.van.engineTemp=70;assert.equal(serviceVanFront(w,'p',metal),'')
 assert.equal(frontBody(w),Math.min(95,damaged+18));assert.equal(rad.durability,oldRad);assert.equal(s.items[metal.id],undefined);assert.equal(s.items[fastener.id],undefined);assert.ok(hammer.durability<100&&key.durability<100)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.store!.van.frontBody,frontBody(w));assert.equal(saved.store!.items[rad.id].durability,oldRad);assert.ok(verify(saved.store!))
 const old=JSON.parse(JSON.stringify(saved));delete old.store.van.frontBody;assert.equal(restore(old,'training',scene).store!.van.frontBody,100)
})
