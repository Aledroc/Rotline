import {practice} from '../characters/growth.ts'
import {owned,ground,refresh,rollDrops,wear} from '../inventory/actors.ts'
import {consume,inside,issue,item,line,rootOf} from '../inventory/ledger.ts'
import type {Thing} from '../inventory/model.ts'
import {visible,type World} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {doorwayFree,localWalls,sceneOf,change,traversable,windowBoardHealth,type Piece,type Position} from '../worldgen/scene.ts'
import {floorOf} from './layout.ts'
import {freeHands} from '../survival/model.ts'

export const windowStrength=80
export const windowOps=['board-window','remove-window-boards'] as const
export type WindowOp=typeof windowOps[number]
export const windowOp=(op:unknown):op is WindowOp=>windowOps.includes(op as WindowOp)
type Reserved={id:string,rev:number,parent:string,count:number}
type WorkPlan={op:WindowOp,pieces:Reserved[],tool:Reserved}
const plans=new WeakMap<object,WorkPlan>()
const ref=(v:Thing,count=1)=>({id:v.id,rev:v.rev,parent:v.parent,count})
/** The authored window ID is shared by its pane fragments. Junction piers
 * remain their own opaque geometry and are never selected as work targets. */
export function occupiedWindow(w:World,piece:Piece){
 const scene=sceneOf(w),plan=scene?.plans.get(piece.owner),floor=scene&&plan&&floorOf(scene,plan)
 const panes=floor?.facade?.filter(e=>e.kind==='window'&&e.id===piece.id)??[piece]
 const bodies=[...Object.values(w.players).filter(p=>p.online),...w.mobs]
 return panes.some(e=>!doorwayFree(e,bodies))
}
/** Client uses only the existing public own counts. Boards are long (1.8m)
 * so the actual server accepts reachable ground boards, not a fictional bag
 * extension. Exact quantities/availability are checked before starting. */
export function windowReason(w:World,id:string,piece:Piece,op:WindowOp){
 const p=w.players[id],health=windowBoardHealth(w,piece)
 if(p.carry.cart||freeHands(p)<2)return 'Освободите обе руки'
 if(!p.bag.tools_01)return 'Нужен молоток в личных вещах'
 if(op==='board-window'){
  if(health)return 'Окно уже укреплено'
  if((p.bag.build_06??0)<4)return 'Нужны 4 гвоздя в личных вещах'
 }else if(!health)return 'Укрепление уже снято'
 if(occupiedWindow(w,piece))return 'Оконный проём занят'
 return ''
}
function reservedByOther(w:World,id:string,idItem:string){
 for(const [key,p] of Object.entries(w.players))if(key!==id&&p.job){
  const plan=plans.get(p.job)
  if(plan&&(plan.tool.id===idItem||plan.pieces.some(v=>v.id===idItem)))return true
 }
 return false
}
function groundReach(w:World,id:string,where:Position){const p=w.players[id],s=sceneOf(w);return !!s&&distance(where,p)<=1.4&&traversable(s,w,p,where,'hand')&&visible(w,p,where,false)}
function accessible(w:World,id:string,v:Thing,boardGround=false){
 const s=w.store!,p=w.players[id],root=rootOf(s,v)
 if(v.bound||v.keyOwner||v.contents.length||v.fluid||v.magRounds||v.durability<=0||line(s,v).some(b=>'sealed' in b&&b.sealed)||root.unavailable||reservedByOther(w,id,v.id))return false
 if(root.owner===id)return !['overflow','loaded','installed'].includes(root.kind)
 return boardGround&&!root.owner&&root.kind==='ground'&&!!root.where&&groundReach(w,id,root.where)
}
export function reserveWindow(w:World,id:string,piece:Piece,op:WindowOp):WorkPlan|string{
 const s=w.store!,p=w.players[id],reason=windowReason(w,id,piece,op)
 if(reason)return reason
 const personal=owned(s,id).filter(v=>accessible(w,id,v)),tool=personal.find(v=>v.definitionId==='tools_01')
 if(!tool)return 'Молоток недоступен · достаньте из личной сумки'
 if(op==='remove-window-boards')return {op,pieces:[],tool:ref(tool)}
 const nearby=Object.values(s.roots).filter(b=>b.kind==='ground'&&!b.unavailable&&b.where&&groundReach(w,id,b.where)).flatMap(b=>inside(s,b).filter(v=>v.definitionId==='build_01'&&accessible(w,id,v,true)))
 const boards=[...personal.filter(v=>v.definitionId==='build_01'),...nearby].slice(0,2)
 if(boards.length<2)return 'Нужны две доступные доски · положите их рядом на пол'
 let left=4;const nails:Reserved[]=[]
 for(const v of personal)if(left&&v.definitionId==='build_06'){const n=Math.min(left,v.count);nails.push(ref(v,n));left-=n}
 if(left)return 'Нужны 4 доступных гвоздя из личных вещей'
 return {op,pieces:[...boards.map(v=>ref(v)),...nails],tool:ref(tool)}
}
export function bindWindowJob(job:object,plan:WorkPlan){plans.set(job,plan)}
export function finishWindowJob(w:World,id:string,job:NonNullable<World['players'][string]['job']>){
 const s=w.store!,p=w.players[id],plan=plans.get(job),piece=localWalls(w,p).find(e=>e.id===job.subject&&e.kind==='window')
 if(!plan||!piece||plan.op!==job.op)return 'Окно или материалы изменились'
 const reason=windowReason(w,id,piece,plan.op)
 if(reason)return reason
 const proof=(part:Reserved,groundAllowed=false)=>{const v=item(s,part.id);return v&&v.rev===part.rev&&v.parent===part.parent&&v.count>=part.count&&accessible(w,id,v,groundAllowed)?v:undefined}
 const tool=proof(plan.tool),items=plan.pieces.map(part=>({part,v:proof(part,true)}))
 if(!tool||items.some(x=>!x.v))return 'Материалы изменились · ничего не потрачено'
 // Single synchronous completion after all IDs, amounts, reach and geometry
 // have been rechecked, including the shared ground boards. No partial charge.
 for(const {part,v} of items)if(!consume(s,v!,part.count))throw Error('Window reservation changed during transaction')
 if(plan.op==='board-window'){
  change(w,piece.id,{windowBoards:windowStrength});wear(s,tool,2)
  practice(w,id,{skill:'building',op:'board-window',object:piece.id,source:'Закрыто окно'})
 }else{
  const salvage=windowBoardHealth(w,piece)>=40
  change(w,piece.id,{windowBoards:0});wear(s,tool,1)
  if(salvage)issue(s,ground(s,p,'После снятия укрепления'),'build_01',1,w.t)
 }
 refresh(w,id);rollDrops(w)
 return ''
}
