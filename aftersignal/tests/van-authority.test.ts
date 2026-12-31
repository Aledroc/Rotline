import assert from 'node:assert/strict'
import test from 'node:test'
import {restore} from '../persistence.ts'
import {boardVan,driveVan,leaveVan,vanExitPoint} from '../worldgen/van-control.ts'
import {carFits} from '../worldgen/scene.ts'
import {normalizeYaw} from '../worldgen/van-dynamics.ts'
import {inShape,orientedBox} from '../worldgen/shape.ts'
import {ward,scene} from './ward.ts'
import {vanFixture} from './van-fixture.ts'

test('Q2.2 • actual geographic guard, valid exit and legacy/restart persisted facing',()=>{
 const {w,p,q}=ward(2),f=vanFixture(w,scene,'p','q'),van=w.sites[1]
 // Old v20 save without new fields remains parked at the exact old location.
 const old=JSON.parse(JSON.stringify(w));delete old.sites[1].yaw;delete old.sites[1].speed
 const legacy=restore(old,'training',scene)
 assert.equal(legacy.sites[1].yaw,0);assert.equal(legacy.sites[1].speed,0)
 assert.equal(legacy.sites[1].x,f.start.x);assert.equal(legacy.sites[1].y,f.start.y)
 assert.ok(boardVan(w,'p'));assert.equal(w.driver,'p')
 for(let i=0;i<24;i++){
  driveVan(w,'p',{x:1,y:1},undefined,12,20)
  assert.ok(carFits(scene,van,{x:Math.cos(van.yaw!),y:Math.sin(van.yaw!)}))
  assert.equal(p.x,van.x);assert.equal(p.y,van.y)
 }
 assert.ok(van.yaw!>.35&&van.speed!>1)
 let hit=false
 for(let i=0;i<120;i++){
  const moving=van.speed!>0;driveVan(w,'p',{x:1,y:1},undefined,12,20)
  assert.ok(carFits(scene,van,{x:Math.cos(van.yaw!),y:Math.sin(van.yaw!)}))
  if(moving&&van.speed===0){hit=true;break}
 }
 assert.ok(hit,'real wall stopped the oriented hull')
 const blocked={x:van.x,y:van.y,yaw:van.yaw,speed:van.speed}
 assert.ok(Math.hypot(blocked.x-f.blocked.x,blocked.y-f.blocked.y)<.15)
 const exit=vanExitPoint(w,'p')!
 assert.ok(exit);assert.ok(leaveVan(w,'p'));assert.equal(w.driver,'')
 assert.equal(van.speed,0);assert.equal(van.yaw,blocked.yaw)
 assert.ok(!inShape(p,orientedBox(van,{x:Math.cos(van.yaw!),y:Math.sin(van.yaw!)},2.4,1.04)))
 assert.deepEqual({x:p.x,y:p.y},{x:exit.x,y:exit.y})
 assert.ok(boardVan(w,'p'))
 for(let i=0;i<20;i++)driveVan(w,'p',{x:-1,y:-1},undefined,12,20)
 assert.ok(van.speed!<0);const keep={x:van.x,y:van.y,yaw:van.yaw!}
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.driver,'');assert.equal(saved.sites[1].speed,0)
 assert.ok(Math.abs(normalizeYaw(saved.sites[1].yaw!-keep.yaw))<1e-8)
 assert.equal(saved.sites[1].x,keep.x);assert.equal(saved.sites[1].y,keep.y)
 assert.equal(saved.players.p.online,false)
})
