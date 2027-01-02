import {district,clear,visible} from '../sim.ts'
import {buildScene,buildLiveScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {blocking,onMap,planAt,pointOf,traversable} from '../worldgen/scene.ts'
import {axis,inShape,leftNormal,offset,lerp} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {solarAt} from '../worldgen/solar.ts'
import {weatherAt} from '../survival/weather.ts'

// Test-only read-only geometry feasibility; actual existing mapped scenes,
// existing saved date/time/light and native physical vision/collision.
// No map generation changes, no runtime AI or actor during actual gameplay.
const rows=[], regions=['osm-47.141,9.521~map','osm-47.231,9.546~map','osm-45.04,38.98~map']
for (const region of regions){
 const scene=region.startsWith('osm-45.')?await buildLiveScene(region,true):buildScene(region)
 const w=district(region,scene)
 if(!w.geo?.calendarStart)continue
 const sun=solarAt(w.t,scene.map.header.lat,w.geo.calendarStart),weather=weatherAt(w.t,w.region,w.geo.seed,w.geo.climateProfile,w.geo.calendarStart)
 const light={x:-sun.shadowX,y:-sun.shadowY},stats={region,tick:w.t,sun: {altitude:sun.altitude,shadowX:sun.shadowX,shadowY:sun.shadowY,minute:sun.minute},precip:weather.precip,all:0,layers:0,back:0,sunlit:0,clearTarget:0,clearSight:0,foot:0}
 const choices=scene.map.plans.filter(p=>p.level===0&&p.walls.some(e=>e.kind==='window')&&p.area>=80).sort((a,b)=>Math.max(b.bounds.right-b.bounds.left,b.bounds.top-b.bounds.bottom)-Math.max(a.bounds.right-a.bounds.left,a.bounds.top-a.bounds.bottom))
 const selected=choices.slice(0,100)
 stats.all=choices.length
 const results=[]
 for(const plan of selected){
  if(results.filter(x=>x.base===24).length>=4)break
  // Only actual wall spans facing bright natural sky. Compute active floor
  // only if its raw plan contains at least one potentially lit outer pane.
  const possible=plan.walls.some(e=>e.kind==='window'&&!e.interior&&distance(e.a,e.b)>.65&&(()=>{const q=pointOf(e),n=leftNormal(axis(e.a,e.b)),a=inShape(offset(q,n,.15),plan.shape),b=inShape(offset(q,n,-.15),plan.shape);return a!==b&&(a?-1:1)*(n.x*light.x+n.y*light.y)>.45})())
  if(!possible)continue
  const floor=floorOf(scene,plan);if(!floor)continue
  stats.layers++
  for(const pane of floor.facade??plan.walls){
   if(pane.kind!=='window'||pane.interior||pane.shared||pane.court||blocking(w,pane,'vision',scene)||distance(pane.a,pane.b)<.65)continue
   const middle=pointOf(pane),n=leftNormal(axis(pane.a,pane.b)),l=inShape(offset(middle,n,.15),plan.shape),r=inShape(offset(middle,n,-.15),plan.shape)
   if(l===r)continue
   const inward=l?n:{x:-n.x,y:-n.y},outward={x:-inward.x,y:-inward.y}
   if(outward.x*light.x+outward.y*light.y<=.45)continue
   stats.back++
   for(const at of [.5,.3,.7])for(const a of [0,.28,-.28,.55,-.55]){
    const q=lerp(pane.a,pane.b,at),c=Math.cos(a),s=Math.sin(a),ray={x:inward.x*c-inward.y*s,y:inward.y*c+inward.x*s}
    const outside={...offset(q,ray,-2),level:0},sky={...offset(q,light,4),level:0}
    if(!onMap(scene,outside)||!onMap(scene,sky)||planAt(scene,outside)||planAt(scene,sky)||!traversable(scene,w,outside,sky,'vision'))continue
    for(const depth of [1,1.8,2.5]){
     const p={...offset(q,ray,depth),level:0}
     if(planAt(scene,p)?.id!==plan.id||!clear(w,p))continue
     stats.clearTarget++
     if(!traversable(scene,w,p,outside,'vision'))continue
     stats.sunlit++
     for(const [base,range] of [[24,25.25],[16.8,17.65]]){
      const m={...offset(p,ray,range),level:0}
      if(!clear(w,m)||!onMap(scene,m,1)||!visible(w,m,p,true)||!visible(w,p,m,true))continue
      stats.clearSight++
      // Prefer actual same interior line or legal physical ground to show
      // genuine AI movement; no forced door or invented path.
      const forward={...offset(m,ray,-.8),level:0}
      if(!traversable(scene,w,m,forward,'walk'))continue
      stats.foot++
      if(results.some(v=>v.base===base&&v.plan===plan.id))continue
      const result={region,plan:plan.id,kind:plan.kind,pane:pane.id,paneA:pane.a,paneB:pane.b,p,m,q,outside,sky,ray,depth,distance:distance(m,p),base,solar:stats.sun,weather:weather.precip,tick:w.t,mPlan:planAt(scene,m)?.id??null,floor:floor.architecture}
      results.push(result)
      console.log('ROTLINE_Q21_BACKLIGHT_FEASIBLE '+JSON.stringify(result))
     }
    }
   }
  }
 }
 console.log('ROTLINE_Q21_BACKLIGHT_REGION '+JSON.stringify({...stats,selected:selected.length,results:results.length}))
 rows.push(...results)
 if(rows.filter(x=>x.base===24).length>=4)break
}
console.log('ROTLINE_Q21_BACKLIGHT_PREFLIGHT '+JSON.stringify({standing:rows.filter(x=>x.base===24).length,crouched:rows.filter(x=>x.base===16.8).length}))
