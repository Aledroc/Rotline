import type {World} from '../sim.ts'
import {sceneOf,planAt} from '../worldgen/scene.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {around} from '../worldgen/spatial.ts'
import {distance2,inShape} from '../worldgen/shape.ts'
import type {Cue} from './events.ts'
import type {FoleyKind} from './foley.ts'

/** Resolve only an already audible local step; no extra AI perception, no
 * environment scan per actor, and never infer a concealed source from a gate. */
export function groundStep(w:World,e:Cue):FoleyKind{
 if(e.indirect)return 'step'
 const scene=sceneOf(w);if(!scene)return 'step'
 if(e.track)return 'stepRoad'
 const plan=planAt(scene,e)
 if(plan){
  const floor=floorOf(scene,plan),zone=floor&&zoneAt(floor,e)
  return zone?.floor==='home'?'stepWood':'stepTile'
 }
 const road=scene.roads.query(around(e,6)).find(r=>distance2(e,r.a,r.b)<=(r.width/2+.18)**2&&(r.level??0)===(e.level??0))
 if(road)return /grass/.test(road.surface)?'stepGrass':/gravel|dirt|earth|ground|unpaved|sand|fine_gravel/.test(road.surface)?'stepGravel':'stepRoad'
 if(scene.map.header.terrain==='polar')return 'stepSnow'
 if(scene.obstacles.query(around(e,.1)).some(m=>['green','forest','park','grass'].includes(m.kind)&&inShape(e,m.shape)))return 'stepGrass'
 return scene.map.header.terrain==='island'?'stepGravel':'stepGrass'
}
