import {shapeBounds,surface} from './shape.ts'
import {cellId,cells} from './spatial.ts'
import type {Plan,Piece} from './scene.ts'

type PackedSegment=[number,number,number,number,number,...number[]]
export type PackedPlan=Omit<Plan,'walls'|'bounds'|'cells'|'ownerCell'|'area'|'entry'> & {w:PackedSegment[],entry:number}

const kinds:Piece['kind'][]=['wall','window','door','arch','inside','glass']

/** Lossless package apart from redundant fields. No overview coordinates enter collision data. */
export function packPlan(p:Plan):PackedPlan{
 const {walls,bounds,cells,ownerCell,area,entry,...plan}=p
 const w=walls.map((s):PackedSegment=>[
  kinds.indexOf(s.kind)+(s.court?8:0)+(s.shared?16:0),s.a.x,s.a.y,s.b.x,s.b.y,...(s.normal?[s.normal.x,s.normal.y]:[])
 ])
 return {...plan,w,entry:walls.findIndex(s=>s.id===entry)}
}
export function inflatePlan(p:PackedPlan):Plan{
 const {w,entry,...plan}=p
 const walls=w.map(([flags,x,y,u,v,n,m],index):Piece=>{
  const piece:Piece={id:p.id+'~'+index,owner:p.id,kind:kinds[flags&7],level:p.level,a:{x,y},b:{x:u,y:v}}
  if(flags&8)piece.court=true
  if(flags&16)piece.shared=true
  if(n!==undefined)piece.normal={x:n,y:m}
  return piece
 })
 const bounds=shapeBounds(p.shape)
 return {...plan,walls,entry:walls[entry]?.id,bounds,cells:cells(bounds),ownerCell:cellId(p.anchor),area:surface(p.shape)}
}
