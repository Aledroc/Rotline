import type {FieldIcon} from './icons.ts'
export type Moodle={key:FieldIcon;level:1|2|3;label:string;detail:string;value:number}
export type Readings={hp:number;energy:number;water:number;food:number;alertness:number;winded?:boolean;bag?:Record<string,number>;vital?:{cold:number;wet:number};carry?:{massG:number;comfortG:number}}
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
  add('wet',severity(100-p.vital.wet,39,20,0),'Промокание','Укройтесь от дождя и высохните.',p.vital.wet)
 }
 const c=p.carry
 if(c&&c.comfortG>0&&c.massG>c.comfortG){
  const ratio=c.massG/c.comfortG
  add('load',ratio>1.3?3:ratio>1.1?2:1,'Перегруз',ratio>1.3?'Бег недоступен. Разгрузите вещи.':'Переносимый вес замедляет движение.',ratio*100)
 }
 return rows.sort((a,b)=>b.level-a.level)
}
