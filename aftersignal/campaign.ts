import type {Convoy} from './community/convoy.ts'
import {practice} from './characters/growth.ts'
import {logistical} from './characters/work.ts'
import {grant,remove} from './inventory/actors.ts'
import {readyActor} from './inventory/state.ts'
import type {World,Point} from './sim.ts'
import {advanceClinic,clinicReady,clinicNeed,type ClinicEvent} from './community/clinic.ts'
import {advanceResident,type Resident} from './community/resident.ts'
import {advanceFourthBed,type Rescue} from './community/fourth-bed.ts'

export const hour=3000
export function campaign(){
 return {reserveUsed:false,antenna:false,aid:false,supplies:0,uptime:0,scheduled:0,deadline:0,
 carrier:'',cargo:null as Point|null,partial:0,won:false,attempts:0,clinic:undefined as ClinicEvent|undefined,resident:undefined as Resident|undefined,fourthBed:undefined as Rescue|undefined,convoy:undefined as Convoy|undefined}
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export const online=(w:World)=>w.power&&w.radio&&w.charge>0
export function serviceNames(w:World){
 const c=w.campaign
 return [c.antenna&&online(w)?'Связь':'—',(!w.spoiled||c.aid&&(!c.clinic||clinicReady(w)))?'Помощь':'—',c.supplies===3?'Снабжение':'—']
}
export function updateCampaign(w:World){
 advanceResident(w)
 advanceFourthBed(w)
 if(!w.sent)return
 const c=w.campaign
 advanceClinic(w)
 if(c.won)return
 if(c.carrier){
 const p=w.players[c.carrier]
 if(!p?.online||c.deadline>0&&w.t>=c.deadline)dropCargo(w,c.carrier)
 return
 }
 c.uptime=serviceNames(w).includes('—')?0:Math.min(4*hour,c.uptime+1)
 if(c.uptime<4*hour||w.t>c.scheduled+hour)c.scheduled=0
}
export function dropCargo(w:World,id:string){
 const c=w.campaign
 if(!id||c.carrier!==id)return
 const {x,y}=w.players[id]
 c.cargo={x,y};c.carrier=''
}
const items=['drink_01','pantry_07','med_01']
const titles=['воду','галеты','бинт']
export function mission(w:World,id:string){
 const p=w.players[id],c=w.campaign
 const island=w.region.endsWith('~island')
 function goal(i:number,text:string,label='',run=()=>{},point:Point=w.sites[i]){
 return {i,p:point,text,label,run}
 }
 if(c.won)return goal(2,island?'Груз на причале · остров снабжён':'Конвой прибыл · район снабжён')
 if(c.cargo){
 if(c.carrier&&c.carrier!==id)return goal(2,'Напарник спасает груз')
 if(c.carrier)return goal(2,'Донести спасённый груз','Сдать груз • частичная доставка',()=>{
 if(c.carrier!==id||!c.cargo)return
 c.partial++;c.carrier='';c.cargo=null;c.scheduled=0
 readyActor(w,id);grant(w,id,'med_01')
 })
 return goal(-1,'Рейс сорван · подобрать груз','Спасти груз пешком',()=>{
 c.carrier=id;c.deadline=0
 },c.cargo)
 }
 if(c.carrier)return goal(2,c.carrier===id?(island?'Доставить груз на причал':'Доставить груз в мастерскую'):'Груз в пути',c.carrier===id?'Завершить первый рейс':'',()=>{
 logistical(w,id,'first','first','Первый рейс')
 practice(w,id,{skill:'trade',op:'contract',object:'first',source:'Первый рейс',kind:'order'})
 c.won=true;c.carrier=''
 })
 if(!online(w))return goal(0,w.charge?'Включить приёмник [2]':'Подзарядить блок')
 if(!c.antenna)return goal(0,'Получить второй ответ','Развернуть антенну',()=>{c.antenna=true})
 if(w.spoiled&&c.clinic&&!clinicReady(w))return goal(4,'Лампа · '+clinicNeed(w)+' · удерживайте E','',undefined,c.clinic.where)
 if(w.spoiled&&!c.aid)return goal(4,'Организовать помощь в больнице','Открыть перевязочную с врачом',()=>{c.aid=true})
 if(c.supplies<3){
 const n=c.supplies,key=items[n]
 const text='Доставить '+titles[n]+(island?' на причал':' в мастерскую')
 if(p.bag[key]>0)return goal(2,text,'Передать '+titles[n],()=>{
   if(c.supplies!==n||!(p.bag[key]>0))return
   readyActor(w,id)
   if(!remove(w,id,key))return
   logistical(w,id,'shop'+n,key,'Снабжение мастерской')
   c.supplies++
   c.reserveUsed=false
 })
 const holder=Object.values(w.players).find(a=>a.online&&a.bag[key]>0)
 if(holder)return goal(-1,'Попросить у напарника '+titles[n]+' · он передаёт через Tab → P','',undefined,holder)
 const locked=w.dead.find(a=>a.bag[key]>0&&(a.down||a.converted||a.carrier||a.stretcher))
 if(locked)return goal(-1,locked.down?'Помочь напарнику с грузом · H':locked.converted?'Груз у обращённого':locked.stretcher?'Груз на носилках · снять тело сзади':'Тело с грузом перемещают','',undefined,locked)
 const pack=w.dead.find(a=>a.bag[key]>0)||
   Object.values(w.players).find(a=>!a.online&&a.bag[key]>0)
 if(pack)return goal(-1,'Забрать '+titles[n]+' из оставленной сумки','',undefined,pack)
 const left=w.lost?.[key]
 if(left)return goal(-1,'Забрать '+titles[n]+' · I → Рядом или Груз','',undefined,left)
 if(c.reserveUsed)return goal(2,'Резерв исчерпан · найти '+titles[n]+' для мастерской')
 return goal(0,'Взять '+titles[n]+' в прачечной','Взять из резерва • '+titles[n],()=>{
   if(c.supplies!==n||c.reserveUsed||p.bag[key]>0)return
   readyActor(w,id)
   grant(w,id,key)
   c.reserveUsed=true
 })
 }
 if(c.uptime<4*hour)return goal(0,'До готовности '+Math.ceil((4*hour-c.uptime)/50)+' игровых мин')
 if(!c.scheduled)return goal(0,'Выбрать отправление [4] +15 мин  [5] +60 мин')
 if(w.t<c.scheduled)return goal(0,'Выезд через '+Math.ceil((c.scheduled-w.t)/50)+' игровых мин')
 if(w.t>c.scheduled+hour)return goal(0,'Окно закрыто · назначить новый рейс')
 return goal(0,'До закрытия окна '+Math.ceil((c.scheduled+hour-w.t)/50)+' игровых мин','Принять груз • 2 игровых часа',()=>{
 c.carrier=id;c.attempts++;c.deadline=w.t+2*hour;c.scheduled=0
 })
}
export function missionAction(w:World,id:string){
 const c=w.campaign,p=w.players[id]
 if(!w.sent||c.won)return
 if(c.carrier&&c.carrier!==id)return
 const g=mission(w,id)
 if(g.label&&distance(p,g.p)<=2.6)return {label:g.label,run:g.run}
}
