import type {World,Point} from './sim.ts'

export const hour=3000
export function campaign(){
 return {reserve:false,antenna:false,aid:false,supplies:0,uptime:0,scheduled:0,deadline:0,
 carrier:'',cargo:null as Point|null,partial:0,won:false,attempts:0}
}
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
export const online=(w:World)=>w.power&&w.radio&&w.charge>0
export function serviceNames(w:World){
 const c=w.campaign
 return [c.antenna&&online(w)?'Связь':'—',c.aid||!w.spoiled?'Помощь':'—',c.supplies===3?'Снабжение':'—']
}
export function updateCampaign(w:World){
 if(!w.sent)return
 const c=w.campaign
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
 function goal(i:number,text:string,label='',run=()=>{},point:Point=w.sites[i]){
 return {i,p:point,text,label,run}
 }
 if(c.won)return goal(2,'Конвой прибыл · район снабжён')
 if(c.cargo){
 if(c.carrier)return goal(2,c.carrier===id?'Донести спасённый груз':'Напарник спасает груз','Сдать груз • частичная доставка',()=>{
 c.partial++;c.carrier='';c.cargo=null;c.scheduled=0
 p.bag.med_01=(p.bag.med_01||0)+1
 })
 return goal(-1,'Рейс сорван · подобрать груз','Спасти груз пешком',()=>{
 c.carrier=id;c.deadline=0
 },c.cargo)
 }
 if(c.carrier)return goal(2,c.carrier===id?'Доставить груз в мастерскую':'Груз в пути',c.carrier===id?'Завершить первый рейс':'',()=>{
 c.won=true;c.carrier=''
 })
 if(!online(w))return goal(0,w.charge?'Включить приёмник [2]':'Подзарядить блок')
 if(!c.antenna)return goal(0,'Получить второй ответ','Развернуть антенну',()=>{c.antenna=true})
 if(w.spoiled&&!c.aid)return goal(4,'Организовать помощь в больнице','Открыть перевязочную с врачом',()=>{c.aid=true})
 if(c.supplies<3){
 const n=c.supplies,key=items[n]
 const text='Доставить '+titles[n]+' в мастерскую'
 if(!c.reserve&&!p.bag[key])return goal(0,'Пополнить запасы для рейса','Взять из резерва • '+titles[n],()=>{
 c.reserve=true
 })
 return goal(2,text,'Передать '+titles[n],()=>{if(!c.reserve)p.bag[key]--;c.reserve=false;c.supplies++})
 }
 if(c.uptime<4*hour)return goal(0,'До готовности '+Math.ceil((4*hour-c.uptime)/50)+' игровых мин')
 if(!c.scheduled)return goal(0,'Выбрать отправление [4] +15 мин  [5] +60 мин')
 if(w.t<c.scheduled)return goal(0,'Выезд через '+Math.ceil((c.scheduled-w.t)/50)+' игровых мин')
 return goal(0,'Окно отправления открыто','Принять груз • 2 игровых часа',()=>{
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
