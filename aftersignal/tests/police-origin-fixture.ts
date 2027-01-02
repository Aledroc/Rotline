import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {planAt,traversable,type Position} from '../worldgen/scene.ts'
import {cellId,distance,interest,stream} from '../worldgen/spatial.ts'
import {readyActor} from '../inventory/state.ts'
import {chooseForm} from '../infected/forms.ts'
import type {PopulationGroup} from '../infected/population.ts'
export const ids=['00000000-0000-4000-8000-000000000895','00000000-0000-4000-8000-000000000896'] as const
/** Actual native Schellenberg police building. Prepare an isolated prior
 * reserve save; no existing body or stock is created/changed after entry
 * by the test. The real server materializes the pending slot normally. */
export function policeOriginFixture(){
 const region='osm-47.231,9.546~map',scene=buildScene(region),world=district(region,scene)
 world.mobs=[];delete world.settlement.day
 const plan=scene.plans.get('osm/way/978469681@0/0/0');assert(plan&&plan.uses.some(u=>u.kind==='police'),'genuine existing police-use building')
 const floor=floorOf(scene,plan);assert(floor)
 assert(!world.sites.some(site=>site.plan===plan.id&&site.open)&&!Object.keys(world.geo!.changes).some(id=>id.startsWith(plan.id+'/'))&&!Object.keys(world.store!.searched).some(id=>id.startsWith(plan.id+'/')),'actual untouched service building prior reserve')
 const wanted=['service','staff','duty','dispatch','briefing','changing','records','office']
 let route:{point:Position,near:Position,far:Position,zone:string,kind:string}|undefined
 scan:for(const kind of wanted)for(const z of floor.zones.filter(z=>z.kind===kind)){
  for(const dy of [0,.5,-.5,1,-1,1.5,-1.5,2,-2])for(const dx of [0,.5,-.5,1,-1,1.5,-1.5,2,-2]){
   const point={x:z.centre.x+dx,y:z.centre.y+dy,level:0}
   if(planAt(scene,point)?.id!==plan.id||zoneAt(floor,point).id!==z.id||!clear(world,point))continue
   const near=[2.6,2.1,1.8,3.2].flatMap(d=>[0,.35,-.35,.7,-.7].map(a=>({x:point.x-Math.cos(a)*d,y:point.y+Math.sin(a)*d,level:0}))).find(p=>clear(world,p)&&planAt(scene,p)?.id===plan.id&&zoneAt(floor,p).id===z.id&&visible(world,p,point,true))
   if(!near)continue
   // First profile is truly outside 64m native living activation margin,
   // yet the reserved actual cell is in its ordinary active neighborhood.
   const far=[75,80,85,70].flatMap(d=>Array.from({length:16},(_,i)=>({x:point.x+Math.cos(i*Math.PI/8)*d,y:point.y+Math.sin(i*Math.PI/8)*d,level:0}))).find(p=>clear(world,p)&&!planAt(scene,p)&&interest([p],scene.map.header.bounds,false).active.has(cellId(point))&&!visible(world,p,point,true))
   if(!far)continue
   route={point,near,far,zone:z.id,kind:z.kind};break scan
  }
 }
 assert(route,'actual police service-zone pending site with physically clear witness and far hidden active-cell profile')
 const uid='z'+(world.nextMob+1).toString(36)
 assert.equal(uid,'z8')
 // One preselected deterministic test seed before this new materialization.
 // Native existing actor-specific draw decides both origin and actual loot;
 // the test does not write any new body origin, item or form.
 const seed='q21-police-native-24',random=stream(seed,'infected',uid),roll=random(),take=random(),category=random()
 assert(roll>=.85&&take<.8&&category>=.65&&category<.9&&chooseForm(seed,uid)==='ordinary')
 world.store!.seed=seed
 for(const [i,id] of ids.entries()){
  const p=world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)
  const pos=i?route.near:route.far,yaw=Math.atan2(route.point.y-pos.y,route.point.x-pos.x)
  Object.assign(p,pos);p.motion.yaw=yaw;p.aimYaw=p.weaponYaw=yaw
  if(i===1)p.online=false
 }
 const cell=cellId(route.point)
 const group:PopulationGroup={id:cell,cell,kind:'commercial',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,pendingMembers:{'0':{...route.point,place:3}}}
 world.population={version:1,groups:{[cell]:group},last:0}
 assert(!world.store!.roots['infected/'+uid]&&!world.mobs.length)
 return {world,scene,route,group,plan:plan.id,uid,seed,roll,take,category}
}
