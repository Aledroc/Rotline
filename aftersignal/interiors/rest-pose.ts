import type {World} from '../sim.ts'
import type {Fixture} from './model.ts'

type Hero=World['players'][string]
// Presentation receipt, never stored in the save. Actual position and rest
// remain the confirmed standing interaction point, including on wake.
const rests=new WeakMap<Hero,{id:string,until:number,x:number,y:number,level:number}>()
export function rememberAuthoredRest(p:Hero,cot:Fixture|undefined){
 if(!cot){rests.delete(p);return}
 rests.set(p,{id:cot.id,until:p.wake,x:p.x,y:p.y,level:p.level})
}
export function authoredRest(w:World,p:Hero){
 const rest=rests.get(p)
 if(!rest||!p.online||p.vital.down||p.vital.deceased||p.track||p.wake!==rest.until||p.wake<=w.t||
  p.x!==rest.x||p.y!==rest.y||p.level!==rest.level||w.geo?.changes[rest.id]?.broken)return
 return rest.id
}
