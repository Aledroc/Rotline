import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceVan,gddLateralDamping,gddRearGrip,gddSideLimit,normalizeYaw,vanPhysics,vanVelocity,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadPrototype,roadWheelbase,vanClassSpec} from '../worldgen/road-prototypes.ts'
import {tractionFor,vehicleTraction} from '../worldgen/vehicle-traction.ts'
import {gripKeys} from './vehicle-grip-fixture.ts'
import {classVanDriveFixture} from './vehicle-class-fixture.ts'
import {boardVan,leaveVan} from '../worldgen/van-control.ts'
import {vanWheelAxles} from '../worldgen/van-wheels.ts'
import {roadBounds,hullOverlap} from '../worldgen/road-vehicle-state.ts'
import {carObstruction} from '../worldgen/scene.ts'
import {nextSurface} from '../worldgen/transport.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
import {distance} from '../worldgen/spatial.ts'
import {tick,type Input} from '../sim.ts'
import {restore} from '../persistence.ts'
import {verify} from '../inventory/ledger.ts'
const close=(a:number,b:number,tol=1e-8)=>assert(Math.abs(a-b)<tol,JSON.stringify({a,b,tol}))
const neutral:Input={x:0,y:0,run:false,slow:false}
const degree=180/Math.PI
test('GDD actual local lateral velocity damping 12/7/4/1.6, bounded rear grip Space turn, old straight exact and complete .12m corner sweep',()=>{
 const model=roadPrototype('sedan'),wheelbase=roadWheelbase('sedan'),base:VanPose={x:100,y:100,level:0,yaw:0,speed:8,wheelAngle:0,sideSpeed:.8}
 const surfaces=[['asphalt',0,20,12],['gravel',0,20,7],['ground',1,20,4],['ice',1,-5,1.6]] as const,results=[]
 let maxSweep=0
 const guard=(a:VanPose,b:VanPose)=>{maxSweep=Math.max(maxSweep,distance(a,b)+Math.hypot(model.bounds.halfLength,model.bounds.halfWidth)*Math.abs(normalizeYaw(b.yaw-a.yaw)));return {level:0}}
 for(const [surface,rain,temp,k] of surfaces){
  const t=tractionFor(surface,rain,temp),q=advanceVan(base,{x:1,y:0},guard,model.speed,20,1,undefined,model.physics,undefined,t,false,true,false,wheelbase,true)
  close(gddLateralDamping(t.terrain),k);close(q.sideSpeed!,.8*Math.exp(-k*.05));close(q.yaw,0)
  assert(q.y>base.y&&Math.abs(q.sideSpeed!)<=gddSideLimit(q.speed));results.push({terrain:t.terrain,k,side:q.sideSpeed})
 }
 const grip=tractionFor('asphalt',0,20),start:VanPose={...base,speed:10,wheelAngle:.20,sideSpeed:-.30},control={x:1,y:.7}
 const hand=advanceVan(start,control,guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase,true)
 const yaw=normalizeYaw(hand.yaw-start.yaw),inertia=start.sideSpeed!*Math.cos(yaw)-(start.speed+hand.speed)*.5*Math.sin(yaw)
 close(hand.sideSpeed!,inertia*Math.exp(-12*gddRearGrip*.05));assert(Math.abs(hand.sideSpeed!)>Math.abs(inertia*Math.exp(-12*.05))&&hand.speed<start.speed&&hand.wheelAngle!>0)
 const residual=advanceVan(start,neutral,guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase,true),residualYaw=normalizeYaw(residual.yaw-start.yaw)
 close(residual.sideSpeed!,(start.sideSpeed!*Math.cos(residualYaw)-(start.speed+residual.speed)*.5*Math.sin(residualYaw))*Math.exp(-12*.05));assert(Math.abs(residual.wheelAngle!)>.035&&residual.speed<start.speed,'Space alone with residual wheels retains normal damping')
 const velocity=vanVelocity(hand);close(velocity.y,Math.sin(hand.yaw)*hand.speed+Math.cos(hand.yaw)*hand.sideSpeed!)
 const old={...base,speed:50/3.6,wheelAngle:0,sideSpeed:0},oldStep=advanceVan(old,{x:1,y:0},guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase),next=advanceVan(old,{x:1,y:0},guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase,true)
 const {sideSpeed,...v2}=next;assert.deepEqual(v2,oldStep);assert.equal(sideSpeed,0)
 let rest=hand;for(let i=0;i<80&&rest.speed;i++)rest=advanceVan(rest,neutral,guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase,true)
 assert.equal(rest.speed,0);assert.equal(rest.sideSpeed,0);const still=advanceVan(rest,neutral,guard,model.speed,20,1,undefined,model.physics,undefined,grip,true,true,false,wheelbase,true);assert.equal(still.x,rest.x);assert.equal(still.y,rest.y);assert.equal(still.yaw,rest.yaw)
 assert(maxSweep<=.12000001)
 console.log('ROTLINE_GDD_LOCAL_LATERAL '+JSON.stringify({results,handbrake:{rearGrip:gddRearGrip,side:hand.sideSpeed,normalSameYaw:inertia*Math.exp(-12*.05),speedBefore:start.speed,speedAfter:hand.speed,yaw:yaw*degree},spaceAloneResidual:{side:residual.sideSpeed,angle:residual.wheelAngle!*degree,normalDamping:true},straightExact:true,sideCap:gddSideLimit(30),maxSweep,stop:true}))
})
test('actual original mapped van shares 2.90m axle, real legal native turning rear-grip/Space and parked fuel/lifecycle; no training/tow adapter change',()=>{
 const f=classVanDriveFixture(48),{world:w,scene,v,id,key,start,road}=f,model=vanClassSpec(w),wheelbase=vanWheelAxles[1]-vanWheelAxles[0],grip=vehicleTraction(w,scene,v)
 const candidates=gripKeys.filter(k=>Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-start.yaw))>.2&&Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-start.yaw))<1.2)
 let turn:typeof key|undefined
 for(const d of candidates){
  let p:VanPose=start,blocked=false
  const guard=(a:VanPose,b:VanPose)=>{if(roadGroundSurface(scene,b)!=='asphalt'||nextSurface(scene,w,a,b,true,vanPhysics.halfWidth)!==undefined||carObstruction(scene,b,{x:Math.cos(b.yaw),y:Math.sin(b.yaw)})||w.roadVehicles!.some(c=>hullOverlap(b,vanPhysics,c,roadBounds(c)))){blocked=true;return}return {level:0}}
  const step=(input:{x:number,y:number},brake=false)=>advanceVan(p,input,guard,model.speed,20,1,undefined,vanPhysics,undefined,grip,brake,false,false,wheelbase,true)
  for(let i=0;i<10;i++)p=step(key);for(let i=0;i<5;i++)p=step(d);for(let i=0;i<8;i++)p=step(d,true)
  if(!blocked){turn=d;break}
 }
 assert(turn,'actual native original van has a clear real mapped turn')
 assert(boardVan(w,id));const tank=w.store!.van,eff=()=>tank.fuel-(tank.fuelRemainder??0),beforeFuel=eff()
 const step=(d:{x:number,y:number},brake=false)=>tick(w,new Map([[id,{...neutral,...d,resist:brake}]]))
 for(let i=0;i<10;i++)step(key)
 const first={...v};for(let i=0;i<5;i++)step(turn)
 const turned={...v};assert(Math.abs(turned.sideSpeed!)>.015&&Math.abs(turned.wheelAngle!)>.035&&Math.abs(normalizeYaw(turned.yaw!-first.yaw!))>.015)
 step(turn,true);const braked={...v};assert(braked.speed!<turned.speed!&&Math.abs(braked.sideSpeed!)>.01)
 const movingSave=restore(JSON.parse(JSON.stringify(w)),w.region,scene),movingVan=movingSave.sites[1];assert(!movingSave.driver&&movingVan.speed===0&&movingVan.wheelAngle===undefined&&movingVan.sideSpeed===undefined&&distance(movingVan,v)<1e-9&&movingVan.yaw===v.yaw);close(movingSave.store!.van.fuel-(movingSave.store!.van.fuelRemainder??0),eff());assert(verify(movingSave.store!))
 for(let i=0;i<20&&(v.speed||v.wheelAngle);i++)step(neutral,true)
 assert.equal(v.speed,0);assert.equal(v.sideSpeed,0);assert.equal(v.wheelAngle,0);assert(distance(start,v)>1)
 const fixed={...v},beforeIdle=eff();for(let i=0;i<150;i++)step(neutral)
 close(beforeIdle-eff(),35,1e-6);assert(distance(v,fixed)<1e-9&&v.yaw===fixed.yaw&&eff()<beforeFuel)
 const save=restore(JSON.parse(JSON.stringify(w)),w.region,scene),r=save.sites[1];assert(!save.driver&&r.speed===0&&r.sideSpeed===undefined&&r.wheelAngle===undefined&&distance(r,v)<1e-9&&r.yaw===v.yaw);close(save.store!.van.fuel-(save.store!.van.fuelRemainder??0),eff());assert(verify(save.store!))
 assert(leaveVan(w,id));assert(v.sideSpeed===undefined&&v.wheelAngle===undefined)
 console.log('ROTLINE_ACTUAL_VAN_LATERAL '+JSON.stringify({road,wheelbase,travel:distance(start,v),turnYaw:normalizeYaw(turned.yaw!-first.yaw!)*degree,angle:turned.wheelAngle!*degree,side:turned.sideSpeed,space:{side:braked.sideSpeed,speedBefore:turned.speed,speedAfter:braked.speed},stationary150:true,idleMl:beforeIdle-eff(),savedFuel:eff(),movingRestart:true,parked:true}))
})
