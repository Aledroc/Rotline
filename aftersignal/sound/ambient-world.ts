import {cabinWindowLeak} from '../worldgen/van-windows.ts'
import {inAnyVehicle} from '../worldgen/van-seats.ts'
import {nearest,distance2} from '../worldgen/shape.ts'
import {isOpen,planAt,waterAt,type Scene} from '../worldgen/scene.ts'
import {inside,visible,type World} from '../sim.ts'
import type {WeatherSample} from '../survival/weather.ts'
import {atmosphereFor,type AmbientState,type Cover} from './ambient-model.ts'

/** One local listener update at most four times a second. Only the chosen
 * island/coastal listener queries water, cached in a four metre cell. */
export function ambientReader(){
 let lastAt=-Infinity,previousScene:WeakRef<Scene>|undefined,shoreCell='',shore=0
 return (w:World,id:string,scene:Scene|undefined,weather:WeatherSample,angle:number,now:number):AmbientState|undefined=>{
  if(now-lastAt<250)return
  lastAt=now
  const p=w.players[id],terrain=atmosphereFor(scene?.map.header.terrain??'',w.region)
  const plan=scene?planAt(scene,p):undefined
  const cover:Cover=p.track&&p.track.deck<0?'tunnel':inAnyVehicle(w,id)?'vehicle':
   plan||!scene&&w.sites.some((a,i)=>i!==1&&inside(p,a,w))?'room':'outside'
  let leak=cover==='vehicle'?cabinWindowLeak(w,id):0
  if(cover==='room'&&plan&&scene){
   // A real open exterior doorway near the listener admits some outside
   // ambience; a wall/closed portal remains filtered. No per-entity query.
   let aperture:ReturnType<typeof nearest>|undefined,best=2.2**2
   for(const e of plan.walls)if(e.kind==='door'&&(e.level??0)===(p.level??0)&&isOpen(w,e)){
    const d=distance2(p,e.a,e.b)
    if(d<best){best=d;aperture=nearest(p,e)}
   }
   if(aperture&&visible(w,p,{...aperture,level:p.level},false))leak=Math.max(0,1-Math.sqrt(best)/2.2)
  }
  if(terrain==='coast'&&scene){
   const cell=[Math.floor(p.x/4),Math.floor(p.y/4)].join('/')
   if(previousScene?.deref()!==scene||cell!==shoreCell){
    previousScene=new WeakRef(scene);shoreCell=cell
    shore=waterAt(scene,p,10)?1:waterAt(scene,p,24)?.5:0
   }
  }else{shore=0;shoreCell='';previousScene=undefined}
  const minutes=(1100+w.t/50)%1440,night=Math.max(0,Math.min(1,Math.max((420-minutes)/60,(minutes-1140)/60)))
  return {terrain,cover,leak,shore,night,angle,weather}
 }
}
