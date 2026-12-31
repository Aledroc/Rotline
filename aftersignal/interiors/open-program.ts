import type {Program,RoomKind} from './presets.ts'
/** Only single-function floor families get a new open plan; hospitals and
 * apartments need their separate protected approaches and existing stairs. */
export type OpenProgram={kind:RoomKind,style:'domestic'|'retail'|'work'|'plain',share:number,wide:number,rooms:RoomKind[]}
export function openProgram(p:Program):OpenProgram|undefined{
 const compatibleLaundry=p.kind==='laundry'&&p.uses.every(u=>['shop','convenience','supermarket','office'].includes(u.kind))
 if(p.secure||p.uses.length&&!compatibleLaundry)return
 const make=(kind:RoomKind,style:OpenProgram['style'],share:number,wide:number,rooms:RoomKind[]):OpenProgram=>({kind,style,share,wide,rooms})
 const order=(first:RoomKind[],skip:RoomKind[])=>[...first,...p.rooms.filter(k=>!first.includes(k)&&!skip.includes(k))]
 switch(p.kind){
  case 'house':case 'detached':case 'terrace':case 'farm':
   return make('living','domestic',.48,4.6,order(['bedroom','kitchen','bath'],['living','garden','barn']))
  case 'supermarket':case 'convenience':case 'shop':case 'hardware':
   return make('groceries','retail',.32,5.2,order([],['groceries','counter','loading','court']))
  case 'fuel':return make('counter','retail',.30,4.5,['parts','switchboard'])
  case 'restaurant':return make('dining','retail',.42,5.7,order(['kitchen','cooler'],['dining','court']))
  case 'warehouse':return make('warehouse','work',.22,5.6,order([],['warehouse','loading']))
  case 'garage':case 'car_repair':return make('garage','work',.27,4.8,order([],['garage']))
  case 'industrial':return make('workshop','work',.22,5.6,order([],['workshop']))
  case 'laundry':return make('wash','work',.36,5.5,order(['switchboard','break','linen'],['wash']))
  case 'office':return make('office','retail',.34,4.8,order([],['office']))
  case 'clinic':case 'diagnostics':return make('reception','retail',.44,5.5,order(['exam','treatment','medical'],['reception']))
  case 'barn':return make('barn','work',.22,4.5,order([],['barn','garden']))
  case 'unknown':return make('utility','plain',.25,3.5,['pantry'])
  case 'abandoned':return make('utility','plain',.20,3.0,[])
 }
}
