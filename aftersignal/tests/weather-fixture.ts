import assert from 'node:assert/strict'
import {weatherAt,weatherHour,weatherDay} from '../survival/weather.ts'
import {clear,type World} from '../sim.ts'
import {planAt,waterAt,type Scene} from '../worldgen/scene.ts'
import type {XY} from '../worldgen/spatial.ts'

export function stormTick(w:World){
 for(let t=6*weatherHour;t<12*weatherDay;t+=10*50){
  const s=weatherAt(t,w.region,w.geo!.seed,w.geo!.climateProfile,w.geo!.calendarStart)
  if(s.precip>=.75&&t>s.transitionEnd+200&&s.frontEnd-t>2000)return t
 }
 throw Error('This repeatable world must have one stable actual weather front')
}
export function weatherPositions(w:World,scene:Scene){
 const origin=w.sites[0],outside=origin.outside!
 let open:XY|undefined
 for(let y=-7;y<=7&&!open;y++)for(let x=-7;x<=7&&!open;x++){
  const p={x:outside.x+x,y:outside.y+y,level:0}
  if(clear(w,p)&&!planAt(scene,p)&&!waterAt(scene,p))open=p
 }
 assert.ok(open&&planAt(scene,origin),'real roof and exterior')
 return {open:{...open,level:0},under:{x:origin.x,y:origin.y,level:0}}
}
