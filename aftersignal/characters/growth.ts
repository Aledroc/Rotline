import type {Avoidance,Push} from './defence.ts'
import type {Swing} from '../combat/melee.ts'
import type {World} from '../sim.ts'
import {visible} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {baseProfile,comfort,factor,rank,validateProfile,walkingNoise} from './creation.ts'
import {jobs,skillKeys,skills,type Clothing,type Profile,type Skill,type Trait} from './catalog.ts'

export const hour=3000,day=24*hour
export const cost=(level:number)=>60+30*level+10*level**2
export type Track='medicine'|'mechanics'
export const choices={
 mechanics:[
  ['Диагност','Показывает скрытые неполадки машины','Донор','Сохраняет крепёж при замене узла'],
  ['Сборщик','Ресурс детали при ремонте +4','Бережливый','Вдвое меньше износ инструмента'],
  ['Автоэлектрик','Больше заряда от пускового устройства','Балансировка','Меньше износ шин'],
  ['Усилитель','Ресурс детали при ремонте +6','Тягач','Меньше потерь при буксировке'],
  ['Мастерская','До 6 единиц материала при разборе автодетали','Испытатель','Дольше сохраняется эффект обслуживания']
 ],
 medicine:[
  ['Чистые руки','Чище при обработке ран','Доврачебная помощь','Больше здоровья при стабилизации'],
  ['Анестезия','Обезболивание действует сильнее','Ортопедия','Шина держится дольше'],
  ['Практик','Больше пользы от обработки','Восстановление','Лучшее восстановление во сне'],
  ['Фармакология','Эффективнее жаропонижающие','Регидратация','Больше воды от раствора'],
  ['Скорая помощь','Прочнее экстренная повязка','Наставник','Дальше передаётся опыт лечения']
 ]
} as const
export type Grade={level:number,xp:number,perks:number[]}
export type Grades=Record<Skill,Grade>
export type Practice={at:number,skill:Skill,xp:number,source:string,taught:boolean,level:number}
export type Logbook={
 revision:number,lessons:number,lessonDay:number,actions:Record<string,number[]>,orders:string[],recent:Practice[],
 induction:number,coffeeAt:number,distance:number,vehicle:number,walkFrom?:{x:number,y:number},
 mentored?:Skill[],avoiding?:Record<string,Avoidance>,examined?:string[],streets?:string[],reports?:string[]
}
export type Character={
 profile:Profile,skills:Grades,book:Logbook,clothing:Clothing,
 motion:{yaw:number,pace:number,distance:number,crouch:number,quiet:boolean,step:number},push?:Push,swing?:Swing,
 sign?:{value:string,t:number},perkToast?:{text:string,until:number}
}
export function character(p:Profile,now=0):Character{
 if(validateProfile(p))throw Error('Неверные данные персонажа')
 const grades=Object.fromEntries(skillKeys.map(k=>[k,{level:rank(p,k),xp:0,perks:[] as number[]}])) as Grades
 return {profile:structuredClone(p),skills:grades,clothing:{},
  motion:{yaw:-Math.PI/2,pace:0,distance:0,crouch:0,quiet:false,step:0},
  book:{revision:1,lessons:0,lessonDay:Math.floor(now/day),actions:{},orders:[],recent:[],induction:now,coffeeAt:now,distance:0,vehicle:0}}
}
export function oldCharacter(role:string,order:number,t:number){
 const profile=baseProfile(role==='medic'?'medic':'mechanic',order)
 return character(profile,t)
}
export function checkCharacter(p:Character,role:string){
 if(validateProfile(p.profile)||p.profile.role!==role)throw Error('Повреждён профиль героя')
 for(const k of skillKeys){
  const g=p.skills[k]
  if(!g||!Number.isInteger(g.level)||g.level<rank(p.profile,k)||g.level>10||
   !Number.isFinite(g.xp)||g.xp<0||g.xp>=cost(g.level)||g.level===10&&g.xp!==0||
   !Array.isArray(g.perks)||g.perks.length>Math.floor(g.level/2)||g.perks.length&&!Object.hasOwn(choices,k)||
   g.perks.some(n=>n!==0&&n!==1))throw Error('Повреждён навык '+k)
 }
 const b=p.book
 if(!b||!Number.isInteger(b.lessons)||b.lessons<0||b.lessons>3||!Array.isArray(b.recent)||
  !Array.isArray(b.orders)||!b.actions||!Number.isInteger(b.revision)||b.revision<1)throw Error('Повреждён журнал опыта')
 for(const n of Object.values(b.actions))if(!Array.isArray(n)||n.length>2||!n.every(Number.isSafeInteger))throw Error('Ошибка учёта повторов')
}
export const level=(p:Partial<Character>,skill:Skill)=>p.skills?.[skill]?.level??0
export const talent=(p:Partial<Character>,track:Track,tier:number,option=0)=>p.skills?.[track]?.perks[tier/2-1]===option
export const trait=(p:Partial<Character>,t:Trait)=>p.profile?.traits.includes(t)??false
export const workTime=(p:Partial<Character>,skill:Skill,base:number)=>base*factor(level(p,skill))
export const capacityOf=(p:Partial<Character> & {food:number})=>comfort(level(p,'strength'),p.food)
export const recoveryBoost=(p:Partial<Character>)=>(trait(p,'sleeper')?1.15:1)*(talent(p,'medicine',6,1)?1.12:1)
export const panicFactor=(p:Partial<Character>)=>trait(p,'nervous')?1.25:trait(p,'calm')?.75:1
export const heatLoss=(p:Partial<Character>)=>trait(p,'chilly')?1.2:1
export const bagDelay=(p:Partial<Character>)=>trait(p,'organized')?.8:1
export function stepNoise(p:Partial<Character>,running:boolean,sneaking:boolean,loaded:boolean){
 return (running?13:sneaking?2:5)*(p.profile?walkingNoise(p.profile):1)*
  (loaded&&level(p,'stealth')>=7?.8:1)*(p.motion?.quiet?.75:1)
}
export function pickBonus(p:Character,key:Track,tier:number,choice:number){
 if(!Object.hasOwn(choices,key)||!Number.isInteger(tier)||tier<2||tier>10||tier%2||choice!==0&&choice!==1)return false
 const g=p.skills[key]
 if(g.level<tier||tier!==g.perks.length*2+2)return false
 g.perks.push(choice);p.book.revision++
 return true
}
type Event={skill:Skill,op:string,object:string,source:string,kind?:'expert'|'order',useful?:boolean}
export function practice(w:World,id:string,e:Event){
 const p=w.players[id],b=p.book,key=e.skill,t=w.t
 if(!p.online||p.hp<=0||!b||e.useful===false||!e.object||!e.op)return 0
 const g=p.skills[key]
 if(g.level>=10)return 0
 const today=Math.floor(t/day)
 if(b.lessonDay!==today){b.lessonDay=today;b.lessons=0}
 const tag=JSON.stringify([e.op,e.object])
 const order=e.kind==='order'
 if(order&&b.orders.includes(e.object))return 0
 const prior=(b.actions[tag]??[]).filter(n=>t-n<hour)
 b.actions[tag]=[...prior,t].slice(-2)
 if(prior.length>=2)return 0
 if(order)b.orders.push(e.object)
 const mentor=b.lessons<3&&Object.values(w.players).some(a=>a.online&&a!==p&&a.hp>0&&!a.wake&&
  level(a,key)-g.level>=3&&distance(a,p)<=(key==='medicine'&&talent(a,'medicine',10,1)?8:4)&&visible(w,a,p,false))
 if(mentor)b.lessons++
 const diary=b.mentored?.includes(key)&&g.level<3?1.2:1
 const spirits=e.kind==='expert'&&(p.morale??60)<25?.9:1
 const xp=(order?20:e.kind==='expert'?8:3)*(prior.length?.25:1)*(mentor?1.2:1)*diary*spirits
 g.xp=Math.round((g.xp+xp)*100)/100
 if(g.xp>=cost(g.level)){
  g.xp=Math.round((g.xp-cost(g.level))*100)/100
  g.level++
  if(g.level===10)g.xp=0
  if(key==='strength')p.carry.comfortG=capacityOf(p)
  p.perkToast={text:skills[key][0]+' · уровень '+g.level+(Object.hasOwn(choices,key)&&g.level%2===0?' · J выбрать бонус':''),until:t+90}
 }
 b.recent=[{skill:key,source:e.source,at:t,xp:Math.round(xp*100)/100,taught:mentor,level:g.level},...b.recent].slice(0,20)
 b.revision++
 if(b.revision%20===0)for(const [k,v] of Object.entries(b.actions))if(!v.some(n=>t-n<hour))delete b.actions[k]
 return b.recent[0].xp
}
export function staffInfo(p:Character){
 const {revision,lessons,lessonDay,induction,coffeeAt,recent,streets,mentored}=p.book
 return {profile:p.profile,skills:p.skills,revision,lessons,lessonDay,induction,coffeeAt,recent,streets,mentored,job:jobs[p.profile.role].name}
}
export type Sheet=ReturnType<typeof staffInfo>
