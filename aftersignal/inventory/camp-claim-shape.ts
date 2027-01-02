import type {Ledger} from './model.ts'
import type {Position} from '../worldgen/scene.ts'
import {distance,type Bounds,type XY} from '../worldgen/spatial.ts'
import {orientedBox,xy,type Shape} from '../worldgen/shape.ts'
import {tentL,tentB,campShelter} from './tent-shape.ts'

export const campKit='camp_16',campBound='mounted-camp-stakes'
export type CampClaimData={bounds:Bounds,tent:string,crate:string,exit:Position}
export type CampPlan={camp:CampClaimData,anchor:Position,tentRoot:string,crateRoot:string,tentPose:string,cratePose:string}
export const groundLevel=(p:Position)=>!p.track&&(p.level??0)===0
export const campCorners=(b:Bounds):Position[]=>[{x:b.left,y:b.bottom,level:0},{x:b.right,y:b.bottom,level:0},{x:b.right,y:b.top,level:0},{x:b.left,y:b.top,level:0}]
export const inCamp=(b:Bounds,p:XY,pad=0)=>p.x>=b.left+pad&&p.x<=b.right-pad&&p.y>=b.bottom+pad&&p.y<=b.top-pad
export const campShape=(b:Bounds):Shape=>[campCorners(b).map(p=>[p.x,p.y] as [number,number])]
export const campSize=(b:Bounds)=>(b.right-b.left)*(b.top-b.bottom)
export const validCampBounds=(b:Bounds)=>!!b&&[b.left,b.right,b.bottom,b.top].every(Number.isFinite)&&b.right-b.left>=2&&b.right-b.left<=6&&b.top-b.bottom>=2&&b.top-b.bottom<=6
/** Four deliberately open boundaries (no magical wall). One clear crossing
 * is verified from the interior strip to the outside of the reserved area. */
export function campExits(b:Bounds){
 const x=(b.left+b.right)/2,y=(b.bottom+b.top)/2
 return [{inside:{x:b.left+.35,y,level:0},outside:{x:b.left-.8,y,level:0}},{inside:{x:b.right-.35,y,level:0},outside:{x:b.right+.8,y,level:0}},{inside:{x,y:b.bottom+.35,level:0},outside:{x,y:b.bottom-.8,level:0}},{inside:{x,y:b.top-.35,level:0},outside:{x,y:b.top+.8,level:0}}]
}
export const campExit=(c:CampClaimData)=>campExits(c.bounds).find(v=>groundLevel(c.exit)&&distance(v.outside,c.exit)<1e-6)
export const isCampCorner=(b:Bounds,p:Position)=>groundLevel(p)&&campCorners(b).some(q=>distance(p,q)<1e-6)
export function campAsset(s:Ledger,id:string,kind:'tent'|'crate'){
 const v=s.items[id],r=v&&s.roots[v.parent],q=r?.where
 if(!v||!r||!q||!groundLevel(q)||![q.x,q.y].every(Number.isFinite)||r.kind!=='ground'||r.owner||r.unavailable||r.contents.length!==1||r.contents[0]!==id||v.durability<=0||v.count!==1)return
 const yaw=kind==='tent'?r.tentYaw:v.storage?.yaw
 if(yaw===undefined||!Number.isFinite(yaw))return
 if(kind==='tent'?(v.definitionId!=='camp_01'||v.bound!=='deployed-tent'||r.object!==campShelter):(v.definitionId!=='home_05'||v.storage?.kind!=='crate'||v.bound||r.object!=='built-storage'))return
 const shape=orientedBox(q,{x:Math.cos(yaw),y:Math.sin(yaw)},kind==='tent'?tentL:.34,kind==='tent'?tentB:.205)
 return {v,r,q,shape,pose:JSON.stringify([q.x,q.y,yaw])}
}
export const campAssetFits=(b:Bounds,asset:ReturnType<typeof campAsset>)=>!!asset&&asset.shape[0].every(p=>inCamp(b,xy(p),.15))
/** O(1) per actual claim. No scanning other containers, no locks on tent or crate. */
export function campStatus(s:Ledger,c:CampClaimData){
 return {tent:campAssetFits(c.bounds,campAsset(s,c.tent,'tent')),crate:campAssetFits(c.bounds,campAsset(s,c.crate,'crate'))}
}
