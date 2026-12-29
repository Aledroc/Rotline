import {appearance,defaultLook,jobs,look,opposites,points,roles,skillKeys,skills,traitKeys,traits,tutorial,
 type Look,type Profile,type Role,type Skill,type Trait} from './catalog.ts'
import {stream} from '../worldgen/spatial.ts'

const names=['Алексей Белов','Майя Корнеева','Агата Нечаева','Артём Рощин','Лев Воронин','Семён Грач','Юрий Волков','Ольга Орлова','Ирина Лука','Виктор Астахов','Сандра Мир','Марат Зимин']
const calls=['Маяк','Ива','Кварц','Филин','Восток','Бриз','Кедр','Ладога','Омут','Тихий','Рысь','Февраль','Арка','Сокол','Кама','Иней','Ясень','Утёс']
export const baseProfile=(role:Role='mechanic',i=0):Profile=>({
 name:names[i%names.length],call:calls[i%calls.length],role,
 look:{...defaultLook,...(role==='medic'?{topColor:8,beard:0,hair:3,face:0,voice:2}:{})},
 bonus:['endurance','repair'],traits:[]
})
const validString=(v:unknown,max:number)=>typeof v==='string'&&v.trim()===v&&v.length>=1&&v.length<=max&&
 /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'\-]*$/u.test(v)
const unique=(v:unknown[])=>new Set(v).size===v.length
const choices=(list:unknown,ids:object)=>Array.isArray(list)&&unique(list)&&list.every(k=>typeof k==='string'&&Object.hasOwn(ids,k))
export function validateProfile(v:Profile,lesson=false){
 if(!v||typeof v!=='object'||!validString(v.name,32)||!validString(v.call,16))return 'Введите имя до 32 символов и позывной до 16'
 if(!(lesson?tutorial:roles).includes(v.role))return lesson?'Для обучения выберите механика или фельдшера':'Неизвестная профессия'
 if(!v.look||typeof v.look!=='object'||Object.keys(v.look).length!==appearance.length||
  !appearance.every(k=>Number.isSafeInteger(v.look[k])&&v.look[k]>=0&&v.look[k]<look[k].length))return 'Проверьте параметры внешности'
 if(!choices(v.bonus,skills)||v.bonus.length!==2)return 'Укажите два разных навыка'
 if(!choices(v.traits,traits)||v.traits.length>4)return 'Выберите до четырёх разных черт'
 if(v.traits.some(t=>v.traits.includes(opposites[t]!)))return 'Противоположные черты несовместимы'
 if(points(v.traits)<0)return 'Не хватает очков черт'
 return ''
}
export function rank(p:Profile,skill:Skill){
 const role=jobs[p.role]
 return (role.primary===skill?2:role.second===skill?1:0)+Number(p.bonus.includes(skill))
}
export function randomized(seed:string,lesson:boolean):Profile{
 const random=stream('character-r1',lesson?'lesson':'free',seed)
 function pick<T>(a:T[]){return a[Math.floor(random()*a.length)]}
 const job=pick(lesson?tutorial:roles),a=pick(skillKeys),b=pick(skillKeys.filter(t=>a!==t))
 const form=Object.fromEntries(appearance.map(k=>[k,Math.floor(random()*look[k].length)])) as Look
 const profile={name:pick(names),call:pick(calls),role:job,look:form,bonus:[a,b],traits:[] as Trait[]}
 const count=Math.floor(random()*5)
 for(let i=0;i<count;i++){
  const available=traitKeys.filter(t=>!validateProfile({...profile,traits:[...profile.traits,t]},lesson))
  if(available.length)profile.traits.push(pick(available))
 }
 return profile
}
/** A compact, self-contained selection. Server reconstructs every numeric advantage. */
export function encodeProfile(p:Profile){
 const error=validateProfile(p)
 if(error)throw Error(error)
 const indexes=[roles.indexOf(p.role),...appearance.map(k=>p.look[k]),...p.bonus.map(k=>skillKeys.indexOf(k)),...p.traits.map(t=>traitKeys.indexOf(t))]
 const raw=indexes.map(i=>i.toString(36)).join('')+'|'+p.name+'|'+p.call
 return 'R1-'+btoa(String.fromCharCode(...new TextEncoder().encode(raw))).replaceAll('/','_').replaceAll('+','-').replaceAll('=','')
}
export function decodeProfile(code:string,lesson=false){
 if(code.length>320||!/^R1-[A-Za-z0-9_-]+$/.test(code))return
 try{
  const bytes=Uint8Array.from(atob(code.slice(3).replaceAll('_','/').replaceAll('-','+')),c=>c.charCodeAt(0))
  const [values,name,call]=new TextDecoder('utf-8',{fatal:true}).decode(bytes).split('|')
  const indexes=Array.from(values,c=>parseInt(c,36))
  const role=roles[indexes.shift()!]
  const look=Object.fromEntries(appearance.map(k=>[k,indexes.shift()])) as Look
  const p={name,call,role,look,bonus:indexes.splice(0,2).map(i=>skillKeys[i]),traits:indexes.map(i=>traitKeys[i])}
  if(!validateProfile(p,lesson)&&encodeProfile(p)===code)return p
 }catch(error){
  if(!(error instanceof TypeError)&&!(error instanceof DOMException))throw error
 }
}
export const factor=(level:number)=>Math.max(.65,1-.035*level)
export const walkingNoise=(p:Profile)=>p.traits.includes('soft')?.85:p.traits.includes('clumsy')?1.2:1
export const comfort=(strength:number,food=100)=>(16000+1500*strength)*(food<25?.9:1)
export function forecast(p:Profile){
 return {weight:comfort(rank(p,'strength'))/1000,noise:5*walkingNoise(p),repair:7*factor(rank(p,'repair'))}
}
