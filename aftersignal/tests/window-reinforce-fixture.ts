import assert from 'node:assert/strict'
import {clear,type World} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {pointOf,traversable,type Scene} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
/** Actual split facade in training: two reachable glass panes share one old
 * ID, with a genuine opaque junction between them. No synthetic wall test. */
export function windowFixture(w:World,scene:Scene){
 for(const plan of scene.map.plans){
  if(plan.level!==0)continue
  const f=floorOf(scene,plan);if(!f?.facade)continue
  for(const first of f.facade){
   if(first.kind!=='window')continue
   const panes=f.facade.filter(e=>e.kind==='window'&&e.id===first.id)
   if(panes.length!==2||panes[0]!==first)continue
   const pier=f.walls.find(e=>e.facadeJamb&&e.id.startsWith(first.id+'/pier/'))
   if(!pier)continue
   const [second]=panes.slice(1),mid=pointOf(first),n=leftNormal(axis(first.a,first.b))
   for(const sign of [-1,1]){
    const a={...offset(mid,n,.9*sign),level:0},b={...offset(mid,n,-.9*sign),level:0},other={...offset(pointOf(second),n,.9*sign),level:0}
    if(clear(w,a)&&clear(w,b)&&clear(w,other)&&distance(a,other)<=1.4&&distance(a,other)>.55&&traversable(scene,w,a,b,'vision')&&traversable(scene,w,a,other,'hand')&&traversable(scene,w,other,{...pointOf(second),level:0},'hand',second.id))return {plan,first,second,pier,a,b,other,mid}
   }
  }
 }
 assert.fail('Нет фактического окна с двумя доступными pane-сегментами и простенком')
}
