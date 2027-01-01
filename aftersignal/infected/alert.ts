import {dist,visible,type Mob,type World} from '../sim.ts'

/** A visible group member notices a nearby ally's agitation, not the location
 * of the ally's target. Each individual must still acquire the target itself. */
export function alertGroup(w:World,source:Mob){
 const group=source.populationGroup,sight=source.sight
 if(!group||!sight||w.t<(sight.alertReady??0))return
 sight.alertReady=w.t+100
 for(const mob of w.mobs){
  if(mob===source||mob.populationGroup!==group||dist(mob,source)>12||
   mob.heard&&mob.heard.until>w.t||!visible(w,mob,source))continue
  mob.heard={x:source.x,y:source.y,level:source.level??0,...(source.track?{track:{...source.track}}:{}),until:w.t+100,seq:0}
 }
}
