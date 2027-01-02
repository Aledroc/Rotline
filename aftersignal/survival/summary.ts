import type {World} from '../sim.ts'
import type {Hero} from '../inventory/actors.ts'
import {fmt,tag} from '../characters/ui.ts'
import {hour,day} from '../characters/growth.ts'
import type {HealthView} from './aid.ts'
import {bleeding} from './trauma.ts'
import {zones} from './model.ts'
import {thermalOutfit,thermalLabel} from './thermal.ts'

export const remaining=(until:number,t:number)=>fmt(Math.max(0,Math.ceil((until-t)/2))/10,1)+' с'
const gameTime=(end:number,t:number)=>fmt(Math.max(0,end-t)/hour,1)+' игр. ч'
const stat=(key:string,value:number)=>key+' '+Math.ceil(value)
export function readings(p:Hero,rest?:string){
 const b=p.vital
 const pain=Math.max(...p.body.map(z=>z.pain)),gear=thermalOutfit(p.clothing),clothing=thermalLabel(gear)
 return [
  ['Вода',p.water,false,p.water<30?'Жажда замедляет возврат сил. Выпейте воду.':'100 мл воды восполняют 4 ед.'],
  ['Сытость',p.food,false,p.food<25?'Комфортная нагрузка −10%. Съешьте порцию.':'Еда восполняет 12–28 ед.'],
  ['Бодрость',p.alertness,false,rest?rest+'. Уберите источник из места отдыха.':p.alertness<25?'Недосып мешает целиться. Отдохните на кровати.':'На кровати можно поспать до 4 ч.'],
  ['Силы',p.energy,false,p.winded?'Тяжёлое дыхание. Передохните до 30 ед.':'Спринт расходует силы. Остановитесь для отдыха.'],
  ['Мораль',p.morale??60,false,(p.morale??60)<25?'Меньше опыта за сложную работу. Поешьте вместе.':'Общий горячий ужин даёт +4 раз в сутки.'],
  ['Боль',pain,true,pain?'Проверьте раны и доступный уход.':'Нет болевых ощущений.'],
  ['Паника',p.panic??0,true,(p.panic??0)>60?'Прицел дрожит. Отойдите в укрытие.':'В безопасности снижается на 3 ед./с.'],
  ['Промокание',b.wet,true,'Защита от дождя '+Math.round(gear.rain*100)+'%. '+(b.wet>60?'Мокрая одежда хуже греет. Уйдите под крышу.':'Укрытие сушит одежду.')],
  ['Холод',b.cold,true,clothing+'. '+(b.cold>60?'Ищите источник тепла.':'Слои одежды уменьшают холод.')],
  ['Перегрев',b.heat??0,true,(b.heat??0)>=25?'Жара ускоряет расход воды и замедляет возврат сил. Отдых в укрытии и лёгкая одежда уменьшают игровой перегрев.':'Перегрев зависит от погоды, одежды и нагрузки.'],
  ['Грязь',p.cleanliness??0,true,p.cleanliness?'Раны чаще воспаляются. Нужны мыло и вода.':'Помойтесь после грязной работы.']
 ] as const
}
export function localCare(p:Hero,i:number,t:number,medical:boolean,forecast:boolean){
 const z=p.body[i],b=p.vital
 const info=tag('div','','woundDetails')
 info.append(tag('div','УЧАСТОК '+String(i+1).padStart(2,'0')+' / 12','caption'),tag('h3',zones[i]))
 const status=z.wound||((z.trauma||z.pain)?'Повреждение':'В норме')
 info.append(tag('p',status,z.loss?'urgent':''))
 const chart=tag('div','','diagnosticMetrics')
 for(const [label,value,bad] of [['Травма',z.trauma,true],['Боль',z.pain,true],['Функция',z.function,false]] as const){
  const n=Math.ceil(Math.max(0,Math.min(100,value))),urgent=bad?n>=45:n<=55
  const cell=tag('div','','diagnosticMetric'+(urgent?' severe':'')),bar=tag('i')
  bar.style.setProperty('--metric',n+'%');bar.setAttribute('role','meter');bar.setAttribute('aria-label',label);bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(n))
  cell.append(tag('span',label),tag('strong',String(n)+(label==='Функция'?'%':'')),bar);chart.append(cell)
 }
 info.append(chart)
 const alert=(text:string,cls='')=>info.append(tag('p',text,'warning '+cls))
 if(z.loss){
  alert('!  Кровотечение'+(medical?'  −'+fmt(bleeding(p,i),3)+' ед./с':'')+
   (z.remaining?' · пройдёт через '+remaining(t+z.remaining,t):b.pressure===i?' · удерживается рукой':''),'urgent')
 }
 if(z.bandaged){
  const ttl=((z.expiry??t)-t)/(b.wet>60?2:1)
  const time=forecast?' · до смены '+gameTime(t+ttl,t):ttl<hour?' · скоро нужна смена':''
  alert('＋  Повязка'+(z.bandageWet?' промокла':'')+time,'stable')
 }
 if(z.complication)alert('◆  Местное осложнение. '+((z.cleanUntil??0)>t?'Уход действует. Отдых ускорит восстановление.':'Обработайте рану и отдохните.'),'local')
 if(z.trauma>=45&&i>=6)alert((p.support??0)>t?'Шина поддерживает ногу.':'Хромота. Используйте игровую шину.')
 if(z.trauma>=45&&i>=2&&i<=5)alert(z.trauma>=70?'Нельзя держать тяжёлые вещи.':'Поиск вещей займёт больше времени.')
 if(z.kind==='burn'&&!z.bandaged)alert('Ожог мешает спать. Примените гель от ожога.')
 return info
}
export function phase(w:World,p:Hero,self:boolean){
 const b=p.vital
 if(b.deceased){
  return tag('div','Путь героя завершён. Базовое снаряжение и личные навыки следующего героя определит новая профессия. Знания сообщества сохранятся.','warning')
 }
 if(b.down){
  const block=tag('div','','warning urgent')
  block.append(tag('h3','До гибели '+remaining(b.down.until,w.t)),tag('p',self?
   'Можно ползти и подать сигнал. Закройте панель для движения.':'Для спасения оставайтесь рядом. Движение или удар прервут помощь.'))
  return block
 }
 const illness=b.syndrome
 if(illness)return tag('div','◎  Синдром укуса · '+gameTime(illness.end,w.t)+(illness.strict?
  ' до обращения. В строгом режиме синдром необратим.':' на обращение в клинику или вызов медика.'),'warning urgent')
 return tag('div')
}
export function reserves(w:World,view:HealthView){
 const block=tag('div')
 const supply=view.water
 if(supply){
  const {hours,ml,party}=supply
  block.append(tag('div','ВОДА НА БАЗЕ','caption'),
   tag('h3',fmt(ml/1000,2)+' л · '+party+' чел.'),
   tag('p',party?'Запаса хватит на '+(hours>=24?Math.floor(hours/24)+' д. ':'')+hours%24+' ч при расходе '+fmt(supply.perHour,1)+' мл/ч.':'Нет активных участников для прогноза.','sub'),
   tag('p',(supply.scope==='home'?'Этаж базы и площадка у входа':'Доступный запас рядом с базой')+' · '+fmt(supply.storedMl/1000,2)+' л в вещах; '+fmt(supply.carriedMl/1000,2)+' л у участников здесь'+(supply.baseMl?' · резерв '+fmt(supply.baseMl/1000,2)+' л':'')+'.','sub'))
 }
 if(w.settlement.debt)block.append(tag('p','Долг соседям · '+w.settlement.debt+' порц. галет','warning local'))
 return block
}
export function memories(view:HealthView){
 const section=tag('div')
 if(!view.journal.length)return section
 section.append(tag('div','ЖУРНАЛ ПОТЕРЬ','caption'))
 for(const record of view.journal){
  const {call,at,reason,last}=record
  const entry=tag('div','','entry')
  const pos='Последняя точка '+Math.round(last.x)+' / '+Math.round(last.y)+' · этаж '+((last.level??0)+1)
  entry.append(tag('strong',call+' · день '+(1+Math.floor(at/day))),tag('div',reason+' · '+pos,'sub'),
   tag('div',record.read?'Дневник прочитан':'Найдите дневник для обучения двум навыкам до уровня 3.','sub'))
  if(record.markAt!==undefined)entry.append(tag('div','Памятная отметка · '+record.markBy+' · день '+(1+Math.floor(record.markAt/day)),'sub'))
  section.append(entry)
 }
 return section
}
