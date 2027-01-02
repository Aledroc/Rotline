import type {World} from '../sim.ts'
import {usesGddVehicleClasses,roadPrototype} from '../worldgen/road-prototypes.ts'
import type {RoadVehicle} from '../worldgen/road-vehicle-state.ts'
import {sceneOf,onMap,type Scene} from '../worldgen/scene.ts'
import {around,clamp} from '../worldgen/spatial.ts'
import {distance2,edges,inShape} from '../worldgen/shape.ts'
import {conditions} from '../survival/conditions.ts'
import {exposureRate} from '../survival/weather.ts'
import {tickHour} from './catalog.ts'
import {children,touch,wettableCargo} from './ledger.ts'
import {mappedPickupCargo} from './cargo-volume.ts'

/** Actual pickup open bed lies between the native rear hull and cab.
 * Conservative circumscribed native footprint; any known overhead plan or
 * road deck, unknown/cold tile, tunnel/track excludes weather sampling.
 * Indexed local geometry only; never scans the district or invents a roof. */
export function exposedPickupBed(scene:Scene,v:RoadVehicle){
 if(v.kind!=='pickup'||v.level!==0||v.track)return false
 const model=roadPrototype(v.kind),L=model.bounds.halfLength,B=model.bounds.halfWidth,end=model.cargo.bedEnd
 if(end===undefined)return false
 const centre=(end-L)/2,p={x:v.x+Math.cos(v.yaw)*centre,y:v.y+Math.sin(v.yaw)*centre},radius=Math.hypot((end+L)/2,B)+.06,area=around(p,radius)
 if(!onMap(scene,p,radius))return false
 if(scene.index.some(area,b=>b.level>=0&&(inShape(p,b.shape)||edges(b.shape).some(e=>distance2(p,e.a,e.b)<radius*radius))))return false
 if(scene.roads.query(area).some(r=>(r.level>0||r.bridge||r.tunnel)&&distance2(p,r.a,r.b)<(r.width/2+radius)**2))return false
 return true
}
const sampleTicks=100,decayTicks=20
type Clock={last:number,start:number}
const clocks=new WeakMap<World,Clock>()
/** Called in the existing one-second inventory decay. Only every five
 * continuous seconds of real simulation, like native clothing. No catch-up
 * after restore or gaps; the actual current sampled pose/weather applies
 * to this small interval. Cargo access UI/lid/lock never shields the bed. */
export function advancePickupCargoWeather(w:World){
 const s=w.store,scene=sceneOf(w)
 if(!s||s.vehicleClassVersion!==1||!scene||!usesGddVehicleClasses(w))return
 const now=w.t,clock=clocks.get(w)
 if(!clock||now<clock.last||now-clock.last>decayTicks){clocks.set(w,{last:now,start:now});return}
 if(now===clock.last)return
 clock.last=now
 const ticks=now-clock.start;if(ticks<sampleTicks)return
 clock.start=now
 const sky=conditions(w);if(sky.tempC<=0||'snow' in sky&&sky.snow)return
 const rate=exposureRate(sky.rain,false)*Math.min(ticks,sampleTicks)/tickHour
 if(!rate)return
 for(const v of w.roadVehicles??[]){
  if(v.kind!=='pickup')continue
  const root=s.roots[v.id+'/cargo'];if(!root?.contents.length||!mappedPickupCargo(root))continue
  const exposed=children(s,root).filter(a=>!a.sealed&&wettableCargo(a)&&(rate>0?a.wet<100:a.wet>0))
  if(!exposed.length||!exposedPickupBed(scene,v))continue
  const changed=[]
  for(const a of exposed){const next=clamp(a.wet+rate,0,100);if(next!==a.wet){a.wet=next;changed.push(a)}}
  if(changed.length)touch(s,...changed)
 }
}
