import assert from 'node:assert/strict'
import {district,spawnHero,tick,type Input,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {onFoot} from '../inventory/actors.ts'
import {available,startAid} from '../survival/aid.ts'
import type {Procedure} from '../survival/model.ts'

export const scene=buildScene('training')
export const idle={x:0,y:0,run:false,slow:false}
export function ward(count=2,seed='ward'){
 const w=district('training',scene)
 w.mobs=[]
 const inputs=new Map<string,Input>()
 for(const id of ['p','q','r','s'].slice(0,count)){
  const p=w.players[id]=spawnHero(w,'mechanic')
  Object.assign(p,onFoot(w.players.p))
  inputs.set(id,{...idle})
 }
 const s=initialize(w,seed)
 function run(n:number){for(let i=0;i<n;i++)tick(w,inputs)}
 return {w,s,run,inputs,...{p:w.players.p,q:w.players.q,r:w.players.r}}
}
export function begin(w:World,id:string,op:Procedure,who=id,zone=1,item?:string){
 const a=available(w,id,who,zone).find(v=>v.op===op&&(!item||v.item===item))
 assert.ok(a,op+' не предлагается')
 assert.ok(!a.reason,op+' · '+a.reason)
 assert.ok(startAid(w,id,who,zone,a.key),op)
 return a
}
