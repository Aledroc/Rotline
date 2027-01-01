import type {World} from '../sim.ts'
import type {Thing} from '../inventory/model.ts'
import {definition} from '../inventory/catalog.ts'
import {actionMs} from '../inventory/verbs.ts'
import type {Skill} from './catalog.ts'
import {level,practice,talent,workTime,type Character} from './growth.ts'

const topics:Record<string,Skill>={
 dress:'medicine',wipe:'medicine',patch:'medicine',pain:'medicine',coolWound:'medicine',burn:'medicine',
 splint:'medicine',stabilize:'medicine',cleanTool:'medicine',clean:'medicine',compress:'medicine',fever:'medicine',
 rehydrate:'medicine',repair:'repair',mend:'repair',connect:'electrical',wire:'electrical',
 install:'mechanics',service:'mechanics',boost:'mechanics',tow:'mechanics',dismantle:'building',glaze:'building',
 brace:'building',fasten:'building',curtain:'building',shelter:'building',cook:'cooking',season:'cooking',
 bake:'cooking',brew:'cooking',fish:'nature',till:'farming',sow:'farming',fertilize:'farming',irrigate:'farming',
 receive:'radio',transmit:'radio',barter:'trade'
}
export function duration(p:Partial<Character>,v:Thing){
 const {action}=definition(v.definitionId),skill=topics[action]
 const base=v.definitionId==='auto_01'?8000:v.definitionId==='auto_03'?10000:v.definitionId==='auto_08'?8000:v.definitionId==='auto_11'?14000:v.definitionId==='auto_20'?12000:v.definitionId==='garage_12'?2500:['auto_14','auto_15','auto_16'].includes(v.definitionId)?12000:v.definitionId==='garage_03'?4000:v.definitionId==='garage_05'?6000:v.definitionId==='garage_06'?8000:v.definitionId==='auto_05'?14000:v.definitionId==='auto_06'?12000:v.definitionId==='auto_12'?14000:['auto_10','auto_28','auto_29'].includes(v.definitionId)?12000:v.definitionId==='auto_04'?16000:v.definitionId==='tools_16'?6000:action==='mend'?7000:actionMs(v)
 if(!skill||v.cooked)return base
 return workTime(p,skill,base)*(action==='stabilize'&&level(p,'medicine')>=7?.8:1)
}
export function landmark(p:{x:number,y:number,level?:number},step=1){
 return Math.round(p.x/step)+','+Math.round(p.y/step)+','+(p.level??0)
}
/** Use completion facts. No rewards for elapsed time, replacing working equipment or opening menus. */
export function used(w:World,id:string,v:Thing,other?:Thing){
 const d=definition(v.definitionId),a=d.action,key=topics[a],p=w.players[id]
 if(!key)return
 let object=v.id,complex=false
 if(key==='building'){
  if(!['brace','fasten','glaze','curtain'].includes(a))return
  object=landmark(p,3);complex=a==='glaze'
 }else if(key==='farming')return // outdoors() records only a committed garden change.
 else if(key==='nature')object=landmark(p,10)
 else if(key==='radio'){
  if(a==='transmit'&&!Object.keys(w.players).some(k=>k!==id&&w.players[k].online&&
   w.players[k].mark?.label==='Напарник · рация'&&w.players[k].mark?.until===w.t+160))return
  object='lamp/'+String(w.sent)
  const reports=p.book.reports??=[]
  if(reports.includes(object))return
  reports.push(object)
 }else if(key==='cooking'){
  if(a!=='cook'&&a!=='bake')return
  object=a==='cook'?v.id:other?.id??v.id
 }else if(key==='medicine'||key==='mechanics'||key==='repair'||key==='electrical'||key==='trade')return
 practice(w,id,{skill:key,op:a,object,kind:complex?'expert':undefined,source:d.name})
}
export function repaired(w:World,id:string,v:Thing,old:number){
 const p=w.players[id],d=definition(v.definitionId),hardware=d.tag==='auto'
 if(hardware&&talent(p,'mechanics',4))v.durability=Math.min(v.maxDurability??100,v.durability+4)
 if(hardware&&talent(p,'mechanics',8))v.durability=Math.min(v.maxDurability??100,v.durability+6)
 practice(w,id,{skill:hardware?'mechanics':'repair',op:'restore',object:v.id,source:d.name,
  kind:old<25?'expert':undefined,useful:v.durability>old&&(hardware?old<35&&v.durability>=35:old<96)})
}
export function logistical(w:World,id:string,topic:string,object:string,source:string){
 const p=w.players[id],b=p.book
 if(b.distance>=16)practice(w,id,{skill:'strength',op:'deliver',object,source,kind:b.distance>=80?'expert':undefined})
 if(b.vehicle>=25)practice(w,id,{skill:'driving',op:'drive',object:topic,source,kind:'expert'})
 b.distance=0;b.vehicle=0
}
export function electrical(w:World,id:string,device:string){
 if(!w.power||!w.charge||!(device==='radio'?w.radio:device==='fridge'?w.fridge:w.lamps))return
 const b=w.players[id].book
 const done=b.reports??=[],key='wired/'+device
 if(done.includes(key))return
 done.push(key)
 practice(w,id,{skill:'electrical',op:'power',object:device,source:'Питание потребителя'})
}
