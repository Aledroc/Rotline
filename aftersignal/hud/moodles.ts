import type {FieldIcon} from './icons.ts'
export type Moodle={key:FieldIcon;level:1|2|3;label:string;detail:string;value:number}
export type Readings={hp:number;energy:number;water:number;food:number;alertness:number;winded?:boolean;panic?:number;morale?:number;cleanliness?:number;body?:{pain:number}[];bag?:Record<string,number>;vital?:{cold:number;wet:number;heat?:number};carry?:{massG:number;comfortG:number}}
const severity=(v:number,warn:number,bad:number,critical:number):1|2|3|0=>v<=critical?3:v<=bad?2:v<=warn?1:0
/** Presentation only: real authoritative needs are interpreted as situational
 * moodles. Zero-level badges do not occupy the screen. */
export function activeMoodles(p:Readings):Moodle[]{
 const rows:Moodle[]=[]
 const add=(key:FieldIcon,level:0|1|2|3,label:string,detail:string,value:number)=>{
  if(level)rows.push({key,level,label,detail,value:Math.max(0,Math.round(value))})
 }
 add('hp',severity(p.hp,90,35,10),'Ранение','Откройте здоровье и осмотрите тело.',p.hp)
 add('water',severity(p.water,50,30,0),'Жажда',p.bag?.drink_01?'Вода — V выпить.':'Найдите питьевую воду.',p.water)
 add('food',severity(p.food,45,25,0),'Голод',p.bag?.pantry_07?'Галеты — B съесть.':'Найдите продукты.',p.food)
 add('energy',severity(p.energy,45,25,8)|| (p.winded?2:0),'Утомление',p.winded?'Тяжёлое дыхание. Отдых до восстановления.':'Отдохните; силы ограничивают бег.',p.energy)
 add('alertness',severity(p.alertness,30,10,0),'Недосып','Найдите безопасное место для сна.',p.alertness)
 if(p.vital){
  add('cold',severity(100-p.vital.cold,39,20,10),'Холод','Найдите укрытие и тёплую одежду.',p.vital.cold)
  add('hot',severity(100-(p.vital.heat??0),75,45,15),'Перегрев','Жара увеличивает жажду и замедляет восстановление сил. Отдохните в укрытии, снимите лишние слои.',p.vital.heat??0)
  add('wet',severity(100-p.vital.wet,39,20,0),'Промокание','Укройтесь от дождя и высохните.',p.vital.wet)
 }
 const pain=Math.max(0,...(p.body??[]).map(z=>z.pain))
 add('pain',severity(100-pain,85,55,20),'Боль','Проверьте раны и доступный уход.',pain)
 const panic=p.panic??0
 add('panic',severity(100-panic,70,39,15),'Паника',panic>60?'Прицел дрожит. Отойдите в укрытие.':'В безопасности паника снижается.',panic)
 const morale=p.morale??60
 add('morale',severity(morale,35,25,10),'Упадок духа',morale<25?'Снижен опыт за сложную работу. Поешьте вместе.':'Совместный горячий ужин улучшает мораль.',morale)
 const dirt=p.cleanliness??0
 add('dirt',severity(100-dirt,79,49,15),'Грязь','Раны чаще воспаляются. Нужны мыло и вода.',dirt)
 const c=p.carry
 if(c&&c.comfortG>0&&c.massG>c.comfortG){
  const ratio=c.massG/c.comfortG
  add('load',ratio>1.3?3:ratio>1.1?2:1,'Перегруз',ratio>1.3?'Бег недоступен. Разгрузите вещи.':'Переносимый вес замедляет движение.',ratio*100)
 }
 return rows.sort((a,b)=>b.level-a.level)
}
