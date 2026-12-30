export function weapon(){
 return {ammo:0,inserted:false,chamber:false,hand:-1,progress:0,reloading:false,reloadMag:undefined as string|undefined}
}
type Shooter=ReturnType<typeof weapon>&{bag:Record<string,number>}
export function beginReload(p:Shooter,reserveRounds=0,looseRounds=p.bag.ammo_01??0){
 if(!p.bag.ranged_01||p.reloading)return
 if(p.progress){p.reloading=true;return}
 if(!p.chamber&&p.inserted&&p.ammo){
 p.progress=1460
 }else if(!looseRounds&&!reserveRounds||!p.bag.ammo_08||p.ammo>=12+Number(p.chamber))return
 p.reloading=true
}
export function interrupt(p:Shooter){
 p.reloading=false
 if(p.progress<450){p.progress=0;p.reloadMag=undefined}
}
export function advanceReload(p:Shooter,ms:number,reserveRounds=0,looseRounds=p.bag.ammo_01??0){
 if(!p.reloading)return false
 const old=p.progress
 p.progress+=ms
 const passed=(time:number)=>old<time&&p.progress>=time
 if(passed(450)&&p.inserted){
 p.hand=p.ammo-Number(p.chamber)
 p.ammo-=p.hand
 p.inserted=false
 }
 if(passed(750)&&p.hand>=0){
 p.bag.ammo_08=(p.bag.ammo_08||0)+1
 p.bag.ammo_01=(p.bag.ammo_01||0)+p.hand
 p.hand=-1
 }
 if(passed(1000)){
 if(!p.bag.ammo_08||!looseRounds&&!reserveRounds){p.progress=0;p.reloading=false;p.reloadMag=undefined;return false}
 p.hand=reserveRounds||Math.min(12,looseRounds)
 if(!reserveRounds)p.bag.ammo_01-=p.hand
 p.bag.ammo_08--
 }
 const click=passed(1350)
 if(click){p.ammo+=p.hand;p.hand=-1;p.inserted=true}
 if(passed(1680)&&p.ammo)p.chamber=true
 if(p.progress>=2050){p.reloading=false;p.progress=0;p.reloadMag=undefined}
 return click
}
export function stripWeapon(p:Shooter){
 if(p.inserted||p.hand>=0)p.bag.ammo_08=(p.bag.ammo_08||0)+1
 const rounds=p.ammo+Math.max(0,p.hand)
 if(rounds)p.bag.ammo_01=(p.bag.ammo_01||0)+rounds
 Object.assign(p,weapon())
}
export function reloadLabel(p:Shooter){
 const t=p.progress
 if(!p.reloading)return t?'R · Продолжить перезарядку':''
 return (t<200?'Подготовка':t<450?'Извлечение':t<850?'Подсумок':t<1220?'Новый магазин':t<1460?'Установка':t<1780?'Затвор':'Прицел')+' · '+Math.floor(t/20.5)+'% · R пауза'
}
