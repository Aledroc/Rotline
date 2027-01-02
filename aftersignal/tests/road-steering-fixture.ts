import {gripFixture,gripGuard,gripKeys} from './vehicle-grip-fixture.ts'
import {advanceVan,normalizeYaw,type VanPose} from '../worldgen/van-dynamics.ts'
import {roadPrototype,roadWheelbase} from '../worldgen/road-prototypes.ts'
import {vehicleTraction} from '../worldgen/vehicle-traction.ts'
import {roadGroundSurface} from '../worldgen/vehicle-tread-surface.ts'
/** Existing genuine actual paved Vaduz route and one adjacent real
 * keyboard bearing. Pre-entry selection only, using the native sweep,
 * not an injected obstacle, map patch or relocation during gameplay. */
export function roadSteeringFixture(ids:readonly [string,string]){
 const f=gripFixture(ids,false,48),{world:w,scene,v,key,start}=f,model=roadPrototype(v.kind),wheelbase=roadWheelbase(v.kind),traction=vehicleTraction(w,scene,v,v.kind)
 const nearby=gripKeys.filter(k=>Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-start.yaw))>.2&&Math.abs(normalizeYaw(Math.atan2(k.y,k.x)-start.yaw))<1.2)
 for(const turn of nearby){
  let p:VanPose=start,blocked=false
  const guard=(a:VanPose,b:VanPose)=>{const q=roadGroundSurface(scene,b)==='asphalt'&&gripGuard(w,scene,v,a,b);if(!q)blocked=true;return q||undefined}
  const tick=(d:{x:number,y:number})=>advanceVan(p,d,guard,model.speed,20,1,undefined,model.physics,undefined,traction,false,true,false,wheelbase,true)
  for(let i=0;i<10;i++)p=tick(key)
  for(let i=0;i<9;i++)p=tick(turn)
  for(let i=0;i<8;i++)p=tick({x:0,y:0})
  if(!blocked&&Math.abs(normalizeYaw(p.yaw-start.yaw))>.12)return {...f,turn,wheelbase}
 }
 throw Error('No actual legal adjacent steering bearing on real Vaduz asphalt '+f.road)
}
