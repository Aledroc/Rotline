import {readDiary} from '../survival/lifecycle.ts'
import {emit} from '../sound/events.ts'
import {level,practice} from '../characters/growth.ts'
import {landmark} from '../characters/work.ts'
import {crops,makePlot,projectPlot,resetPlot,seedOf,sowPlot,yieldOf} from './garden.ts'
import {definition,tickHour} from './catalog.ts'
import {move,touch} from './ledger.ts'
import {carrying,ground,notify,onFoot,wear,grant} from './actors.ts'
import {drain,useUnit} from './care.ts'
import {discharge} from './loadout.ts'
import {clear,visible,target,type World} from '../sim.ts'
import {planAt,sceneOf,waterAt} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import type {Request,Thing} from './model.ts'
import {placeStorage} from './storage.ts'
import {isBedBase,isBedAccessory} from './bedding-shape.ts'
import {deployBed} from './bedding.ts'
import {deployTent} from './tent.ts'

function write(w:World,id:string,text:string){
 const p=w.players[id]
 p.notes=[...(p.notes??[]),text].slice(-30)
}
export function outdoors(w:World,id:string,v:Thing,c:Request):string|undefined{
 const s=w.store!,p=w.players[id],d=definition(v.definitionId),a=d.action,here=onFoot(p),scene=sceneOf(w)
 const opt=c.point&&distance(p,c.point)<=12?{x:c.point.x,y:c.point.y,level:p.level}:here
 const mark=(label:string,at=here,until=w.t+160)=>{p.mark={...at,label,until}}
 const active=(kind:string,duration:number)=>{(s.spots??=[]).push({...opt,kind,until:w.t+duration})}
 if(['throw','alarm','whistle','flare','smoke','mark'].includes(a)){
  if(!clear(w,opt)||!visible(w,p,opt,false))return 'NO_ACCESS'
  if(a==='mark'){
   mark('Метка мелом',opt,w.t+12*tickHour);wear(s,v,10);return ''
  }
  if(a==='flare'||a==='smoke'){
   active(a,400);useUnit(s,v)
   mark(a==='flare'?'Сигнал':'Дым',opt,w.t+400);return ''
  }
  w.noise={...opt,end:w.t+(a==='whistle'?40:a==='throw'?240:160)}
  emit(w,{...opt,t:w.t,type:'noise'})
  if(a==='throw')useUnit(s,v)
  else wear(s,v,2)
  return ''
 }
 if(['spot','compass','read','time','record','receive','transmit'].includes(a)){
  if(a==='transmit'){
   if(!discharge(w,id,v,2))return 'Нужны две заряженные батарейки AA'
   const recipients=Object.entries(w.players).filter(([k,q])=>q.online&&k!==id&&
    (w.radio&&w.charge>0||distance(q,p)<120)&&carrying(s,k,'signal_02')?.charge)
   for(const [k,q] of recipients){
    q.mark={...here,label:'Напарник · рация',until:w.t+160}
    notify(w,k,'Напарник на связи · метка на 8 с')
   }
   write(w,id,'87,4 МГц · ответов '+recipients.length)
   emit(w,{...here,type:'radio',t:w.t});return ''
  }
  if(a==='spot'){
   const found=w.mobs.filter(m=>distance(p,m)<=55&&visible(w,p,m)).sort((a,b)=>distance(a,p)-distance(b,p))[0]
   if(found)mark('Угроза',onFoot(found))
   else mark('В секторе спокойно')
  }
  if(a==='compass'){
   const goal=target(w,id)
   const bearing=Math.round(Math.atan2(goal.p.x-p.x,goal.p.y-p.y)*180/Math.PI+360)%360
   write(w,id,goal.text+' · '+bearing+'° · '+Math.round(distance(p,goal.p))+' м')
   mark(goal.text,onFoot(goal.p))
  }
  if(a==='read'){
   const clue=readDiary(w,id,v.id)??({paper_01:'В мастерской работает обмен. Откройте I рядом со стойкой.',paper_05:'Служебный ключ ищите в ключнице дежурного.',paper_06:'Груз предназначен мастерской.',paper_07:'Холод и приёмник расходуют 56 Вт.',paper_08:'Пуск требует заряда не ниже 15%.',paper_09:'Мокрую ткань можно высушить полотенцем.',paper_10:'Четыре порции воды на грядку.',paper_11:'Овощи готовьте в кастрюле у тепла.',paper_12:'В рацию входят две батарейки AA.'} as Record<string,string>)[d.id]
   p.knowledge=Array.from(new Set([...(p.knowledge??[]),d.id]))
   if(!w.settlement.knowledge.includes(d.id))w.settlement.knowledge.push(d.id)
   write(w,id,d.name+' · '+(clue??('Отметка смены · '+Math.round(p.x)+' / '+Math.round(p.y))))
  }
  if(a==='record'){
   mark(d.name,here,w.t+tickHour*24)
   write(w,id,d.name+' · '+Math.round(p.x)+' / '+Math.round(p.y)+' · '+target(w,id).text)
  }
  if(a==='time'){
   const day=(18*60+20+Math.floor(w.t/50))%1440
   write(w,id,Math.floor(day/60)+':'+String(day%60).padStart(2,'0')+' · день '+(1+Math.floor(w.t/72000)))
  }
  if(a==='receive'){
   const desc='lamp/'+String(w.sent)
   if(p.role==='dispatcher'&&p.book.reports?.includes(desc))write(w,id,'Повтор передачи · источник подтверждён')
   if(level(p,'radio')>=3)write(w,id,'Передатчик · '+Math.round((Math.atan2(w.sites[0].x-p.x,w.sites[0].y-p.y)*180/Math.PI+360)%360)+'°')
   write(w,id,w.sent?'«Вижу лампу. Уже иду».':'87,4 МГц · «Пока горит зелёная…»')
   mark('Эфир',onFoot(w.sites[0]))
  }
  wear(s,v,.25)
  return ''
 }
 if(a==='light'){
  if(!v.active){
   if(v.definitionId!=='utility_05'&&!discharge(w,id,v,1))return 'NO_CHARGE'
   p.light=true;p.lightUntil=w.t+tickHour*2
   if(v.definitionId==='utility_05'){useUnit(s,v);return ''}
   p.torchId=v.id
   v.active=true
  }else{v.active=false;p.light=false;delete p.torchId;delete p.lightUntil}
  touch(s,v);return ''
 }
 if(a==='ignite'){
  const positions=Array.from({length:8},(_,i)=>{
   const yaw=p.motion.yaw+i*Math.PI/4
   return {x:p.x+.9*Math.cos(yaw),y:p.y+.9*Math.sin(yaw),level:p.level}
  })
  const at=(c.point?[opt]:positions).find(q=>distance(q,p)>=.5&&distance(q,p)<=1.4&&clear(w,q)&&visible(w,p,q,false))
  if(!at)return 'Нужно свободное место рядом для огня'
  ;(s.spots??=[]).push({...at,kind:'fire',until:w.t+tickHour})
  mark('Огонь · не наступайте',at, w.t+120)
  if(d.id==='camp_12')wear(s,v,3)
  else useUnit(s,v)
  return ''
 }
 if(a==='place'&&['home_05','home_06'].includes(d.id))return placeStorage(w,id,v)
 if(isBedBase(d.id))return deployBed(w,id,v)
 if(isBedAccessory(d.id))return 'Выберите разложенную постель рядом'
 if(d.id==='camp_01')return deployTent(w,id,v)
 if(['shelter','place','coolRoom'].includes(a)){
  const b=ground(s,p,d.name)
  const result=move(s,v,b)
  if(result.code)return result.code
  v.active=true;touch(s,v)
  if(a==='shelter'){p.energy=Math.min(p.energy+18,100);p.heatUntil=w.t+tickHour}
  if(a==='coolRoom')p.fever=Math.max(0,(p.fever??0)-10)
  s.base.comfort+=a==='place'?2:1
  return ''
 }
 if(a==='rest'||a==='remember'||a==='play'){
  if(a==='rest')p.energy=Math.min(100,p.energy+14)
  else {p.morale=Math.min(100,(p.morale??60)+6);p.panic=Math.max(0,(p.panic??0)-8)}
  if(a==='play')emit(w,{...here,t:w.t,type:'use'})
  wear(s,v,.5)
  return ''
 }
 if(a==='fish'){
  if(!scene||p.level||!waterAt(scene,p,3))return 'Подойдите к берегу'
  const rod=carrying(s,id,'farm_13'),line=carrying(s,id,'farm_14'),hook=carrying(s,id,'farm_15'),bait=carrying(s,id,'farm_16')
  if(!rod||!line||!hook||!bait)return 'Нужны удочка, леска, крючок и наживка'
  wear(s,rod,1);wear(s,line,2);wear(s,hook,2);useUnit(s,bait)
  grant(w,id,'fresh_13')
  return ''
 }
 if(['till','sow','fertilize','irrigate'].includes(a)){
  if(p.level||p.track||scene&&(planAt(scene,p)||waterAt(scene,p)))return 'Нужна земля на улице'
  const plots=s.plots??=[],plot=plots.find(b=>distance(b,p)<.95),skill=level(p,'farming')
  if(plot)Object.assign(plot,projectPlot(plot,w.t))
  const experience=(op:string,where:Parameters<typeof landmark>[0],source:string,expert=false)=>
   practice(w,id,{skill:'farming',op,object:landmark(where),source,kind:expert?'expert':undefined})
  if(a==='till'){
   if(!plot){
    plots.push(makePlot(here,w.t));wear(s,v,2);experience('till',here,'Подготовлена грядка');return ''
   }
   if(plot.failed){
    resetPlot(plot,w.t);wear(s,v,2)
    write(w,id,'Погибшие растения убраны · можно снова сеять');return ''
   }
   const result=yieldOf(plot,skill)
   if(!result)return plot.seed?'Урожай ещё не созрел':'Грядка уже подготовлена'
   // Commit the one crop harvest before normal physical item grants. A second
   // player reaching this same plot sees an empty bed, never another crop.
   resetPlot(plot,w.t);wear(s,v,2)
   grant(w,id,result.produce,result.count)
   if(result.seed)grant(w,id,result.seed)
   const source='Урожай · '+definition(result.produce).name+' × '+result.count+
    (result.seed?' · семена возвращены':'')
   write(w,id,source);experience('harvest',plot,source,true);return ''
  }
  if(!plot)return 'Подготовьте грядку'
  if(plot.failed)return 'Растения погибли · уберите их инструментом'
  if(a==='sow'){
   if(plot.seed)return 'NO_SLOT'
   if(d.id==='farm_12'&&skill<3)return 'Высадка рассады · земледелие 3'
   if(!seedOf(d.id))return 'INCOMPATIBLE'
   if(!sowPlot(plot,d.id,skill,w.t))return 'NO_NEED'
   useUnit(s,v)
   const source='Посев · '+crops[seedOf(d.id)!].name+(d.id==='farm_12'?' · рассада 25%':'')
   write(w,id,source);experience('sow',plot,source)
  }else if(a==='fertilize'){
   if(plot.nutrients>=100)return 'NO_NEED'
   plot.nutrients=Math.min(100,plot.nutrients+35);useUnit(s,v)
   experience('fertilize',plot,'Питание почвы')
  }else{
   if(plot.water>=100)return 'NO_NEED'
   if(!v.fluid?.type.startsWith('drink_')||!drain(s,v,250))return 'Наберите воду в лейку'
   plot.water=Math.min(100,plot.water+20)
   experience('irrigate',plot,'Полив грядки')
  }
  return ''
 }
}
