import type {InventoryView,Receipt,Request,Root} from '../inventory/model.ts'

export const lessons=['walk','door','loot','health','journal'] as const
export type Lesson=typeof lessons[number]
export const completeMask=(1<<lessons.length)-1
type Save={v:1,done:number,skipped:boolean}
type StoragePort=Pick<Storage,'getItem'|'setItem'>
export type WalkEvidence={x:number,y:number,level:number,t:number,life:number,total:number,foot:boolean}
const empty=():Save=>({v:1,done:0,skipped:false})
const bit=(lesson:Lesson)=>1<<lessons.indexOf(lesson)
export const coachKey=(profile:string)=>'rotline:training:v1:'+profile
function read(storage:StoragePort,profile:string):Save{
 try{
  const x=JSON.parse(storage.getItem(coachKey(profile))??'null')
  if(x?.v===1&&Number.isInteger(x.done)&&x.done>=0&&x.done<=completeMask&&typeof x.skipped==='boolean')return x
 }catch{}
 return empty()
}
/** Only authoritative physical stride progress counts, never predicted pixels,
 * a reconnect/respawn, carrying by another actor, a ladder or a vehicle. */
export function traveled(a:WalkEvidence,b:WalkEvidence){
 const ticks=b.t-a.t,meters=b.total-a.total,d=Math.hypot(b.x-a.x,b.y-a.y)
 if(!a.foot||!b.foot||a.life!==b.life||a.level!==b.level||ticks<=0||ticks>20||
  !Number.isFinite(meters)||!Number.isFinite(d)||meters<=0||d<.001||
  meters>6.1*ticks/20+.08||d>meters+.045)return 0
 return Math.min(d,meters)
}
export function trainingProgress(profile:string,storage:StoragePort){
 let state=read(storage,profile),last:WalkEvidence|undefined,movement=0,connected=false
 const save=()=>{try{storage.setItem(coachKey(profile),JSON.stringify(state))}catch{}}
 const current=()=>lessons.find(x=>!(state.done&bit(x)))
 const count=()=>lessons.filter(x=>!!(state.done&bit(x))).length
 const active=()=>connected&&!state.skipped&&state.done!==completeMask
 function mark(lesson:Lesson){
  if(!active()||state.done&bit(lesson))return false
  state.done|=bit(lesson);save();return true
 }
 function connection(training:boolean){
  if(training===connected)return
  connected=training;last=undefined;movement=0
 }
 function observe(point:WalkEvidence,crossed:(before:WalkEvidence,after:WalkEvidence)=>boolean){
  if(!active())return false
  const previous=last;last=point
  const moved=previous?traveled(previous,point):0
  if(!moved||!previous)return false
  let change=false
  if(!(state.done&bit('walk'))){movement+=moved;if(movement>=2.2)change=mark('walk')||change}
  if(!(state.done&bit('door'))&&crossed(previous,point))change=mark('door')||change
  return change
 }
 return {state:()=>({...state}),current,count,active,connected:()=>connected,mark,observe,connection,
  skip(){if(connected){state.skipped=true;last=undefined;movement=0;save()}},
  resume(){if(connected){state.skipped=false;last=undefined;movement=0;save()}},
  restart(){if(connected){state=empty();last=undefined;movement=0;save()}},
  discontinuity(){last=undefined;movement=0}
 }
}
type Stock=Pick<InventoryView,'roots'|'items'>
function rootOf(view:Stock,id:string):Root|undefined{
 // Bounded traversal of the real, received inventory graph. A nested player
 // bag is personal just as its outer root is. Missing/stale ancestry fails.
 for(let depth=0;depth<32&&id;depth++){
  const root=view.roots.find(v=>v.id===id);if(root)return root
  const row=view.items.find(v=>v.id===id);if(!row)return
  id=row.parent
 }
}
export type LootProof={commandId:string,kind:'Retrieve'|'MoveItem'|'TakeAll'}
export function lootRequestProof(view:Stock|undefined,c:Partial<Request>,profile:string):LootProof|undefined{
 if(!view||!c.commandId||!c.from||!(c.type==='Retrieve'||c.type==='MoveItem'||c.type==='TakeAll'))return
 const from=rootOf(view,c.from.id)
 if(!from||from.owner===profile||from.kind==='market')return
 if(c.type==='MoveItem'&&(!c.to||rootOf(view,c.to.id)?.owner!==profile))return
 return {commandId:c.commandId,kind:c.type}
}
export function lootReceiptProof(proof:LootProof|undefined,r:Receipt){
 if(!proof||proof.commandId!==r.commandId)return false
 // A TakeAll may complete partially before a later item fails; only the
 // server's positive moved count proves an actual acquisition in that case.
 return proof.kind==='TakeAll'?(r.moved??0)>0:r.code==='OK'
}

