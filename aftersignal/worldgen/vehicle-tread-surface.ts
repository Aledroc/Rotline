/** Native scene substrate, not an invented procedural road material. The
 * original OSM importer already preserves Road.surface and explicit deck. */
import {onMap,planAt,waterAt,type Scene} from './scene.ts'
import {around,type XY} from './spatial.ts'
import {distance2} from './shape.ts'
import type {WeatherSample} from '../survival/weather.ts'
import type {TreadSurface} from './vehicle-treads.ts'
const soft=new Set(['unpaved','ground','earth','dirt','grass','gravel','fine_gravel','compacted','sand','mud','woodchips','pebblestone','grass_paver'])
export const isSoftRoad=(surface:string)=>soft.has(surface)
export function roadGroundSurface(scene:Scene,p:XY){
 let roadSurface:string|undefined,best=Infinity
 for(const r of scene.roads.query(around(p,.01))){
  if(r.level!==0||r.bridge||r.tunnel)continue
  const score=distance2(p,r.a,r.b)/(r.width*r.width/4)
  if(score<=1&&score<best){best=score;roadSurface=r.surface}
 }
 return roadSurface
}
export function groundTreadSurface(scene:Scene,p:XY,weather:Pick<WeatherSample,'rain'|'snow'>):TreadSurface|undefined{
 if(!onMap(scene,p,.04)||waterAt(scene,p,.04)||planAt(scene,{...p,level:0}))return
 const roadSurface=roadGroundSurface(scene,p)
 if(weather.snow)return 'snow'
 if(roadSurface!==undefined&&!soft.has(roadSurface))return weather.rain>=.15?'wet':undefined
 return weather.rain>=.15?'mud':'dust'
}
