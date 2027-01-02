import {forageOffer,type ForageOffer} from '../inventory/forage.ts'
import type {RoadElectricalServiceView} from '../inventory/road-electrical-service.ts'
import {rootOf} from '../inventory/ledger.ts'
import {convoyCrateInfo} from '../community/convoy.ts'
import {memorialsNear} from '../survival/memorial.ts'
import {restSanitationHint} from '../survival/rest-sanitation.ts'
import {isSpare,rimCondition} from '../worldgen/wheel-hardware-state.ts'
import {tyrePressureBand,tyrePressure} from '../worldgen/tyre-pressure-state.ts'
import {hygieneHint,washable,washItemMl} from '../inventory/hygiene.ts'
import type {World,Mob} from '../sim.ts'
import {visible,loadWatts,cfg} from '../sim.ts'
import {vanPhysics} from '../worldgen/van-dynamics.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Position} from '../worldgen/scene.ts'
import {hour,level,practice,talent} from './growth.ts'
import {definition,tickHour} from '../inventory/catalog.ts'
import {freshness,lifeOf} from '../inventory/climate.ts'
import {crops,projectPlot,seedOf,suitableWater} from '../inventory/garden.ts'
import type {Thing} from '../inventory/model.ts'
import {notify,onFoot} from '../inventory/actors.ts'

export type Trace=Position & {at:number,size:number}
export type Insight={streets?:string[],hints:string[],near?:Position,skills:number[],rest?:string,memorials?:Position[],electricalPriority?:true,forage?:ForageOffer}
export function recordTrace(w:World,m:Mob){
 const tracks=w.traces??=[]
 if(m.track||tracks.some(t=>w.t-t.at<200&&t.level===m.level&&distance(t,m)<4))return
 const nearby=w.mobs.filter(z=>z.level===m.level&&distance(z,m)<6).length
 tracks.unshift({...onFoot(m),at:w.t,size:nearby})
 if(tracks.length>180)tracks.pop()
}
export function closestTrace(w:World,id:string,radius:number){
 const p=w.players[id]
 return w.traces?.filter(t=>w.t-t.at<3*hour&&distance(t,p)<=radius&&visible(w,p,t,false))
  .sort((a,b)=>distance(a,p)-distance(b,p))[0]
}
function describe(w:World,id:string,at:Trace){
 const p=w.players[id],s=level(p,'sight'),seconds=w.t-at.at
 const age=p.role==='ranger'||s>=3?(seconds<hour/2?' · свежие':seconds<2*hour?' · меньше двух часов':' · старые'):''
 const number=s<7?'':at.size<=1?' · одиночный след':at.size<5?' · небольшая группа':' · много следов'
 return 'Следы'+age+number
}
export function observe(w:World,id:string){
 const p=w.players[id],track=closestTrace(w,id,1.4)
 if(!track){notify(w,id,'Нет следов в пределах 1,4 м');return}
 const b=p.book.examined??=[],key=track.at+'/'+Math.floor(track.x)+'/'+Math.floor(track.y)
 const note=describe(w,id,track)
 notify(w,id,note)
 if(b.includes(key))return
 b.push(key)
 if(b.length>180)b.shift()
 practice(w,id,{skill:'sight',op:'track',object:key,source:note})
}
export function fieldInsights(w:World,id:string):Insight{
 const p=w.players[id],s=w.store!,hints:string[]=[]
 const near=closestTrace(w,id,1.4)
 if(near)hints.push('L · '+describe(w,id,near))
 const plot=s?.plots?.find(t=>!p.level&&!p.track&&distance(p,t)<1.4)
 if(plot){
  const bed=projectPlot(plot,w.t),seed=seedOf(bed.seed)
  hints.push(seed?crops[seed].name+' · '+(bed.failed?'погибла · убрать':bed.stage>=100?'урожай готов':Math.floor(bed.stage)+'% роста'):'Грядка · свободна')
  if(p.role==='grower'||level(p,'farming')>=3){
   hints.push('Влажность почвы '+Math.round(bed.water)+'% · питание '+Math.round(bed.nutrients)+'%')
   if(seed&&!bed.failed&&bed.stage<100)hints.push('Плохие проверки '+(bed.adverse??0)+' / 3 · '+(!suitableWater(bed.water)?bed.water<35?'нужен полив':'избыток воды':bed.nutrients<20?'нужен компост':'условия подходят'))
  }
 }
 if(p.role==='electrician'||level(p,'electrical')>=3){
  const watts=loadWatts(w)
  if(w.power)hints.push('Линия · '+watts+' Вт · запас '+Math.floor(w.charge*.9)+' Вт·ч')
 }
 const van=w.sites[1]
 if(s&&distance(p,van)<3.2&&visible(w,p,van)){
  const battery=s.items[s.equipment.auto_01]
  if(p.role==='mechanic')hints.push('Фургон · класс шин '+s.van.tyre)
  if(battery&&talent(p,'mechanics',2))hints.push('Диагностика · батарея '+Math.floor(battery.charge)+'% · износ '+Math.round(100-battery.durability)+'%')
  if(level(p,'driving')>=3&&w.geo)hints.push('Отпускание педали · '+(cfg.drive**2/(2*vanPhysics.idleBrake)).toFixed(1)+' м с '+Math.round(cfg.drive*3.6)+' км/ч')
 }
 const rest=restSanitationHint(p);if(rest)hints.push(rest)
 const memorials=memorialsNear(w,id),forage=forageOffer(w,id)
 if(forage)hints.push('E удержать · '+(forage.reason??forage.label))
 return {...(forage?{forage}:{}),...(memorials?{memorials}:{}),...(w.geo&&w.region!=='training'&&level(p,'electrical')>=7?{electricalPriority:true as const}:{}),hints,near:near?onFoot(near):undefined,streets:p.book.streets,...(rest?{rest}:{}),skills:[level(p,'medicine'),level(p,'stealth'),level(p,'building')]}
}
export function itemInsight(w:World,id:string,v:Thing,road?:RoadElectricalServiceView){
 const p=w.players[id],d=definition(v.definitionId),info:string[]=hygieneHint(d.id)
 const cargo=convoyCrateInfo(w,v);if(cargo)info.push(cargo)
 if(v.dirt>0&&washable(v))info.push('Отмыть водой · '+washItemMl(v)+' мл')
 if(d.id==='garage_04')info.push('Буксирный трос · две реальные точки крепления спереди/сзади', 'Буксировка до 15 км/ч · V между остановленными машинами')
 else if(isSpare(v))info.push('Цельная запаска M · только колёса M', 'Шина '+Math.floor(v.durability)+'% · '+tyrePressureBand(tyrePressure(v))+(v.tyrePunctured?' · прокол':''),'Диск '+Math.floor(rimCondition(v)!)+'% · одна физическая деталь')
 else if(d.tag==='auto'&&(p.role==='mechanic'||level(p,'mechanics')>=3)){
  const size=['S','M','L'][d.number-14],skill=level(p,'mechanics'),own=rootOf(w.store!,v).owner===id
  // This is the existing authorized, open, current service view of one
  // actual nearby road car, built once per private inventory response.
  const target=skill>=3&&own?road?.rows.find(r=>r.definitionId===d.id):undefined
  info.push(size?'Шина класса '+size+' · '+(w.store!.van.tyre===size?'подойдёт':'нужен другой размер'):target?'Деталь автомобиля · '+target.label:'Деталь фургона')
  if(target&&road){const donor=Math.floor(v.durability),delta=donor-target.value
   info.push('Механика 3 · '+road.label+' / '+target.label+' · донор '+donor+'% / установлено '+target.value+'% · разница '+(delta>0?'+':'')+delta+' п.п.')
  }else{const old=w.store!.items[w.store!.equipment[d.id]]
   if(old&&skill>=3&&distance(p,w.sites[1])<3.2&&visible(w,p,w.sites[1]))info.push('Установлено · '+Math.floor(old.durability)+'% ресурса')
  }
  if(own&&skill>=7&&v.durability<(v.maxDurability??100))info.push('Механика 7 · при ремонте ручным инструментом до +6 п.п. сверх обычного восстановления, в пределах ресурса')
 }
 if(p.role==='tailor'&&['wear','guard','wash','carry'].includes(d.tag)){
  const material=definition('salvage_01')
  info.push('Разбор · лоскуты × '+Math.max(1,Math.min(5,Math.floor(d.massG/material.massG))))
  if(v.durability<100)info.push('Поддаётся ремонту')
 }
 if(p.role==='cook'&&lifeOf(v)&&freshness(v)!=='spoiled'){
  const left=lifeOf(v)-(v.fluid?.warm??v.warm)/tickHour
  info.push('При +4 °C ещё около '+Math.floor(left*5)+' ч')
 }
 if(d.id==='farm_12')info.push(level(p,'farming')>=3?'Томат · рост 25% при высадке':'Нужно земледелие 3')
 else {const seed=seedOf(d.id);if(seed)info.push(crops[seed].name+' · '+crops[seed].days+' игровых суток при нормальном уходе')}
 if(level(p,'trade')>=3)info.push('Базовая цена · '+d.value+' за единицу')
 if(p.role==='dispatcher'&&d.action==='receive'&&p.book.reports?.includes('lamp/'+String(w.sent)))info.push('Этот сигнал уже слышали')
 return info
}
