import {weapon} from './reload.ts'
import {campaign,dropCargo} from './campaign.ts'
import {cfg,body,needs,checkLots,type World} from './sim.ts'
import {bindScene,type Scene} from './worldgen/scene.ts'

/** Apply the chain on a detached copy. Failure never mutates the source object. */
export function migrate(raw:World,target=cfg.version){
const w=structuredClone(raw)
if(!Array.isArray(w.sites)||w.sites.length<5||!w.players||!Array.isArray(w.mobs))throw Error('Повреждён мир')
w.exchange??=0;w.offers=[]
if(w.version===1){
 Object.assign(w,{version:2,caseTaken:w.sites[4].empty,stored:w.sent,spoiled:false,cold:18000,charge:w.power?600:0,fridge:w.power,radio:w.power})
 if(w.sent)for(const p of [...Object.values(w.players),...w.dead])for(const k of ['clinic_05','clinic_06','clinic_12'])delete p.bag[k]
}
if(w.version===2){
 for(const p of Object.values(w.players))Object.assign(p,needs())
 w.version=3
}
if(w.version===3){
 for(const p of Object.values(w.players))p.body=body()
 w.version=4
}
if(w.version===4){w.campaign=campaign();w.version=5}
if(w.version===5){for(const z of w.mobs)z.hp=Math.ceil(z.hp*100/3);w.version=6}
if(w.version===6){
 for(const p of Object.values(w.players)){
 const ammo=p.ammo
 const inserted=!!ammo&&!!p.bag.ammo_08
 if(inserted)p.bag.ammo_08--
 Object.assign(p,weapon(),{ammo,chamber:ammo>0,inserted})
 }
 w.version=7
}
if(w.version===7){
 // Старый общий резерв не имел владельца. Возвращаем его на склад.
 const legacy=w.campaign as typeof w.campaign & {reserve?:boolean}
 delete legacy.reserve
 legacy.reserveUsed=false
 w.version=8
}
if(w.version===8&&target>=9){
 // v8 stored gameplay positions, not map polygons. Keep these coordinates and legacy layout.
 for(const p of Object.values(w.players))p.level=0
 w.version=9
}
if(w.version!==target)throw Error('Несовместимый мир')
return w
}

export function restore(raw:World,key:string,scene?:Scene){
const w=migrate(raw)
if((w.region??'')!==key||!!scene!==!!w.geo)throw Error('Сохранение относится к другому плану')
if(scene)bindScene(w,scene)
for(const p of Object.values(w.players)){p.online=false;p.wake=0;p.alertness??=100}
dropCargo(w,w.campaign.carrier)
w.driver=''
w.lamps??=false
w.region??=''
checkLots(w)
return w
}
