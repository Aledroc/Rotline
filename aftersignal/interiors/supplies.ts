import type {World} from '../sim.ts'
import {stream} from '../worldgen/spatial.ts'
import data from '../data.json' with {type:'json'}
import type {Fixture,Interior} from './model.ts'
import {palette} from './presets.ts'

export function stock(w:World,f:Interior,v:Fixture){
 const key=w.geo!.seed,rand=stream(key,'cabinet',v.id)
 const pick=palette[v.kind].stock
 if(v.kind==='lockbox'){
  const secured=data.loot.find(p=>p.id==='secure_locker')!
  if(rand()>=secured.nonEmpty)return []
  const list:string[]=[]
  const times=1+Math.floor(rand()*2)
  for(let i=0;i<times;i++){
   let x=Math.floor(rand()*100)
   for(const [name,n] of Object.entries(secured.weights)){
    x-=Number(n)
    if(x>=0)continue
    list.push(name==='ranged_01'&&(list.includes(name)||w.region==='training')?'ammo_01':name)
    break
   }
  }
  return list
 }
 if(!pick.length||f.program.kind==='abandoned'&&rand()<.75)return []
 return [pick[Math.floor(rand()*pick.length)]]
}
export const labelOf=(key:string)=>data.catalog.find(i=>i.id===key)?.name??key
