import type {CrateGrip} from '../inventory/crate-carry.ts'
import type {Position} from '../worldgen/scene.ts'
import type {PatientPose} from './care-session.ts'
import type {CabinAidContext} from './cabin-aid.ts'
import type {Skill,Clothing} from '../characters/catalog.ts'
import type {weapon} from '../reload.ts'

export const zones=['Голова','Торс','Левое предплечье','Правое предплечье','Левое плечо','Правое плечо','Левая голень','Правая голень','Левое бедро','Правое бедро','Левая стопа','Правая стопа']
export const injuries={graze:'Ссадина',cut:'Разрез',deep:'Глубокая рана',bruise:'Ушиб',burn:'Ожог',bite:'Укус',scratch:'Царапина'} as const
export type Injury=keyof typeof injuries
export type Zone={
 episode:number,treated:boolean,trauma:number,pain:number,loss:number,bandaged:boolean,wound:string,remaining:number,
 function:number,kind?:Injury,dressed?:number,expiry?:number,reopen?:number,bandageWet?:number,
 contaminated?:number,complication?:number,cleanUntil?:number,recovery?:number,healedAt?:number
}
export function body():Zone[]{
 return zones.map(()=>({episode:0,treated:false,trauma:0,pain:0,loss:0,bandaged:false,wound:'',remaining:0,function:100}))
}
export const spreadModes={normal:'Вероятностное заражение',strict:'Заражение от каждого укуса',none:'Без заражения'}
export const spreadRules={
 normal:'Укус 35%, царапина 2%. Первые признаки через 4 игровых часа, затем 20 часов на помощь клиники.',
 strict:'Каждый проникший укус приводит к обращению через 24–48 игровых часов. Синдром необратим.',
 none:'Синдром укуса и обращение отключены. Обычные раны и местные осложнения сохраняются.'
}
export const modes={first:'Помощь соседей (обучение)',common:'Обычное спасение',silence:'Одна стабилизация'}
export type Mode=keyof typeof modes
export type Spread=keyof typeof spreadModes
export type Rules={mode:Mode,spread:Spread}
export const defaultRules=(region:string):Rules=>({mode:region==='training'||region===''?'first':'common',spread:'normal'})
export function parseRules(mode:unknown,spread:unknown):Rules|undefined{
 if(typeof mode!=='string'||typeof spread!=='string'||!Object.hasOwn(modes,mode)||!Object.hasOwn(spreadModes,spread))return
 return {mode:mode as Mode,spread:spread as Spread}
}
export type Loadout={
 places:[string,string][],gun:ReturnType<typeof weapon>,gunId?:string,roundDef?:string,magDef?:string,
 pinned?:string[],clothing:Clothing,kit?:string
}
export type Down={at:number,until:number,root:string,loadout:Loadout,signal?:number}
export type Episode={at:number,zone:number,episode:number,kind:Injury,chance:number,roll:number,affected:boolean}
export type Syndrome={at:number,symptoms:number,end:number,strict:boolean,zone:number}
export type Vital={
 life:number,revision:number,wet:number,cold:number,heat?:number,falls:number,selfUsed:boolean,saved:boolean,neighbour:boolean,
 restAt?:number,away?:boolean,meal?:number,hotMeal?:number,mealDay?:number,fastUntil?:number,
 pressure?:number,drag?:string,crateGrip?:CrateGrip,exposures:Episode[],syndrome?:Syndrome,
 jumps:Record<string,number>,unsafeUntil:number,drain:number[],waterCost:number,lastSample:number,waterSampleTicks?:number,
 down?:Down,deceased?:string,job?:Treatment,deathReason?:string,lastHit?:number
}
export function vital(life=1,t=0):Vital{
 return {life,revision:0,wet:0,cold:0,heat:0,falls:0,selfUsed:false,saved:false,neighbour:false,
  exposures:[],jumps:{},unsafeUntil:0,drain:[],waterCost:0,lastSample:t,waterSampleTicks:0}
}
export const operations=['pressure','release','help','self','signal','neighbour','clinic','medic','treat','drag','drop','wash','settle','memorial','stretcher-permission','stretcher-load','stretcher-unload'] as const
export type Procedure=typeof operations[number]
export type AidRequest={op:Procedure,who?:string,zone?:number,item?:string,life:number,count?:number,revision:number,episode?:number}
export type Treatment=AidRequest & {
 start:number,until:number,origin:Position,hp:number,label:string,from?:string,rev?:number,
 downAt?:number,victimLife:number,object?:string,patientPose?:PatientPose,cabin?:CabinAidContext
}
export type Remains=Position & {root?:string,bag:Record<string,number>,accessKeys?:string[],stretcher?:string,
 down?:string,record?:string,converted?:string,carrier?:string}
export type Memorial={key:string,owner:string,name:string,call:string,at:number,last:Position,reason:string,
 best:Skill[],turn:boolean,diary:string,read?:string,marked?:{where:Position,at:number,by:string}}
export type Environment={rain:number,tempC:number,windX?:number,windY?:number}
export type Settlement={
 records:Memorial[],knowledge:string[],debt:number,blood:(Position & {at:number})[],
 changes:number,day?:Environment
}
export function settlement():Settlement{
 return {records:[],knowledge:[],debt:0,changes:0,blood:[]}
}
export function armPain(p:{body:Zone[]}){
 return Math.max(p.body[2].trauma,p.body[3].trauma,p.body[4].trauma,p.body[5].trauma)
}
export function freeHands(p:{body:Zone[],vital:Vital,carry:{hands:number}}){
 return Math.max(0,(p.vital.drag||p.vital.crateGrip?0:p.vital.pressure!==undefined||armPain(p)>=70?1:2)-p.carry.hands)
}
export const awake=(p:{hp:number,wake:number,vital:Vital})=>p.hp>0&&!p.wake&&!p.vital.down&&!p.vital.deceased
export const clamp=(n:number)=>Math.max(0,Math.min(100,n))
