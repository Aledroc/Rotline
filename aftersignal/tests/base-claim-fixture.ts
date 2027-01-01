import assert from 'node:assert/strict'
import {district,spawnHero,clear,visible,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {planAt,type Plan,type Scene,type Position} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as project} from '../interiors/geometry.ts'
import {findStoragePlacement} from '../inventory/storage.ts'
import {inspectBaseFloor} from '../inventory/base-claim.ts'
import {readyActor} from '../inventory/state.ts'
import {distance} from '../worldgen/spatial.ts'
export function realClaimHomes(w:World,s:Scene,id:string,count=4){
 // Actual imported homes used in previously accepted residential verification,
 // plus native local residential candidates (no generated test rectangles).
 const preferred=['1056616220','345087556','158670754','1209337485','246468131','331295231','364645400'].map(id=>s.plans.get('osm/way/'+id+'@0/0/0')).filter((p):p is Plan=>!!p)
 const candidates=[...preferred,...s.map.plans.filter(p=>p.level===0&&['house','detached'].includes(p.kind)&&p.area>85&&p.area<300&&!preferred.includes(p)).slice(0,22)]
 const results:{plan:Plan,at:Position,peer:Position,bed:string,room:string,exit:string}[]=[]
 const actor=w.players[id],previous={x:actor.x,y:actor.y,level:actor.level}
 for(const plan of candidates){if(plan.level!==0||w.sites.some(v=>v.plan&&s.plans.get(v.plan)?.building===plan.building)||s.map.spawn.some(v=>planAt(s,v)?.building===plan.building)||results.some(x=>x.plan.building===plan.building))continue
  const f=floorOf(s,plan);if(!f||f.legacyFallback||!f.fixtures.some(v=>v.kind==='cot'))continue
  const points=[...f.fixtures.filter(v=>v.kind!=='cot').map(v=>v.stand),...f.goals.map(g=>project(f.frame,g.local,f.level))]
  for(let y=f.outline.bounds.bottom+.75;y<f.outline.bounds.top-.5;y+=.75)for(let x=f.outline.bounds.left+.75;x<f.outline.bounds.right-.5;x+=.75)points.push(project(f.frame,{x,y},0))
  for(const at of points){if(!clear(w,at)||planAt(s,at)?.id!==plan.id)continue;Object.assign(actor,at);const board=findStoragePlacement(w,id,'board');if(!board?.wall)continue
   const fit=inspectBaseFloor(w,id,s,plan);if('error' in fit)continue
   let peer:Position|undefined
   for(const r of [.65,.8,1,1.2]){for(let n=0;n<16;n++){const q={x:at.x+Math.cos(n*Math.PI/8)*r,y:at.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(w,q)&&planAt(s,q)?.id===plan.id&&distance(q,board.where)<1.25&&visible(w,q,board.where,false)){peer=q;break}}if(peer)break}
   if(!peer)continue
   results.push({plan,at,peer,bed:fit.bed.id,room:fit.bed.room,exit:fit.ways[0].id});break
  }
  if(results.length>=count)break
 }
 Object.assign(actor,previous);assert.equal(results.length,count,JSON.stringify(results.map(x=>x.plan.id)));return results
}
export function claimWorld(ids:readonly string[],count=4){const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene);w.mobs=[];for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,'mechanic',i);readyActor(w,id)}const homes=realClaimHomes(w,scene,ids[0],count);Object.assign(w.players[ids[0]],homes[0].at);if(ids[1])Object.assign(w.players[ids[1]],homes[0].peer);return {w,scene,homes}}
