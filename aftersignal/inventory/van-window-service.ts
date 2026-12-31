import type {World} from '../sim.ts'
import {vanLocked} from './van-lock.ts'
import {visible} from '../sim.ts'
import {nearVanWindow,vanWindowPart,vanWindowPoint,vanWindowLabel,vanWindowRead,windowChanged,type VanWindowSide} from '../worldgen/van-windows.ts'
import type {Thing} from './model.ts'
import {rootOf,move} from './ledger.ts'
import {owned,wear,ground,refresh,rollDrops,notify} from './actors.ts'
import {practice} from '../characters/growth.ts'

export function reachableVanWindow(w:World,id:string){
 const p=w.players[id],side=p&&nearVanWindow(w,p)
 if(!side||!p.online||p.hp<=0||p.vital.down||p.vital.deceased||!visible(w,p,vanWindowPoint(w,side),false))return
 return side
}
export function inspectVanWindow(w:World,id:string,side:VanWindowSide){
 if(reachableVanWindow(w,id)!==side)return
 const row=vanWindowRead(w,side)
 notify(w,id,vanWindowLabel[side]+' · '+row.condition+'%'+(row.condition===0?' · разбито':row.open?' · открыто':' · закрыто')+'. Для замены нужен комплект стекла, отвёртка, ключ.',9)
}
export function serviceVanWindow(w:World,id:string,v:Thing,option?:string){
 const s=w.store!,p=w.players[id],side=reachableVanWindow(w,id)
 if(vanLocked(w)||!side||p.carry.hands>=2||rootOf(s,v).owner!==id)return 'NO_ACCESS'
 if(v.definitionId!=='auto_20'||v.count!==1||v.durability<=0)return 'INCOMPATIBLE'
 if(option!==undefined&&option!=='glass:'+side+':'+vanWindowRead(w,side).generation)return 'STALE_CONTAINER'
 const current=vanWindowPart(s,side)
 if(!current||current===v)return 'NO_TARGET'
 const tools=owned(s,id),driver=tools.find(x=>x.definitionId==='tools_02'&&x.durability>0),key=tools.find(x=>x.definitionId==='tools_04'&&x.durability>0)
 if(!driver||!key)return 'Нужны отвёртка и гаечный ключ'
 const dest=s.roots['van/installed'],where=ground(s,p)
 const into=move(s,v,dest,1,{preview:true}).code,out=move(s,current,where,1,{preview:true}).code
 if(into||out)return into||out
 if(move(s,current,where).code)return 'NO_VOLUME'
 const result=move(s,v,dest)
 if(result.code){move(s,current,dest,1,{internal:true});return result.code}
 s.van.windows![side]=v.id;s.van.windowOpen![side]=false;windowChanged(s,side)
 wear(s,driver,.4);wear(s,key,.3)
 practice(w,id,{skill:'mechanics',op:'service',object:'van/glass/'+side,source:vanWindowLabel[side],kind:'expert'})
 refresh(w,id);rollDrops(w);return ''
}
export function replaceSelectedVanWindow(w:World,id:string,side:VanWindowSide,generation:number){
 if(reachableVanWindow(w,id)!==side||vanWindowRead(w,side).generation!==generation)return
 const spare=w.store&&owned(w.store,id,'auto_20').find(v=>v.durability>0)
 const code=spare?serviceVanWindow(w,id,spare,'glass:'+side+':'+generation):'Нет целого дверного стекла'
 notify(w,id,code||'Установлено · '+vanWindowLabel[side],6)
}
