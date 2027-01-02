import type {Ledger} from './model.ts'
import {campKit,campBound,campExit,campStatus,validCampBounds,isCampCorner,type CampClaimData} from './camp-claim-shape.ts'
import {touches} from '../worldgen/spatial.ts'
export type BaseRole='main'|'post'
type BaseIdentity={board:string,owner:string,role:BaseRole,rev:number}
export type IndoorClaim=BaseIdentity & {plan:string,building:string,room:string,bed:string,exit:string,camp?:never}
export type OutdoorClaim=BaseIdentity & {camp:CampClaimData,plan?:never,building?:never,room?:never,bed?:never,exit?:never}
export type BaseClaim=IndoorClaim|OutdoorClaim
export const baseBoardRoot='base-board'
export const baseClaimOptions=['base-main','base-post','base-inspect','base-release'] as const
export type BaseClaimOption=typeof baseClaimOptions[number]
export const baseClaimOption=(v:unknown):v is BaseClaimOption=>typeof v==='string'&&(baseClaimOptions as readonly string[]).includes(v)
export const baseRoleLabel=(role:BaseRole)=>role==='main'?'Главная база':'Пост'
export type BaseClaimView={role:BaseRole,own:boolean,releaseBlocked?:string,camp?:{tent:boolean,crate:boolean}}
export type BaseClaimsView={main:boolean,ownMain:boolean,posts:number,boards:Record<string,BaseClaimView>}
export function claimView(s:Ledger,id:string,visibleIds:Iterable<string>):BaseClaimsView|undefined{
 const claims=Object.values(s.baseClaims??{}),main=claims.find(c=>c.role==='main'),posts=claims.filter(c=>c.role==='post').length,boards:Record<string,BaseClaimView>={}
 let related=claims.some(c=>c.owner===id)
 for(const itemId of visibleIds){if(['home_11',campKit].includes(s.items[itemId]?.definitionId))related=true;const c=s.baseClaims?.[itemId];if(c)boards[itemId]={role:c.role,own:c.owner===id,...(c.camp?{camp:campStatus(s,c.camp)}:{}),...(c.role==='main'&&posts?{releaseBlocked:c.camp?'Сначала снимите метки обслуживаемых постов':'Сначала снимите доски обслуживаемых постов'}:{})}}
 return related?{main:!!main,ownMain:main?.owner===id,posts,boards}:undefined
}
/** Ledger structural invariant, independent of temporary room/exit damage. */
export function validBaseClaims(s:Ledger){
 const rows=Object.entries(s.baseClaims??{}),main=rows.filter(([,v])=>v?.role==='main'),posts=rows.filter(([,v])=>v?.role==='post')
 if(rows.length>3||main.length>1||posts.length>2||posts.length&&(!main.length||posts.some(([,v])=>v.owner!==main[0][1].owner)))return false
 const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=250
 const buildings=new Set<string>(),camps:CampClaimData[]=[]
 for(const [id,c] of rows){const v=s.items[id],r=v&&s.roots[v.parent]
  if(!c||id!==c.board||!text(c.owner)||!Number.isSafeInteger(c.rev)||c.rev<1||c.role!=='main'&&c.role!=='post'||r?.kind!=='ground'||r.object!==baseBoardRoot||r.owner||r.contents.length!==1||r.contents[0]!==id||!r.where||r.where.track)return false
  if(c.camp!==undefined){
   const q=c.camp
   if(!q||c.plan!==undefined||c.building!==undefined||c.room!==undefined||c.bed!==undefined||c.exit!==undefined||v.definitionId!==campKit||v.bound!==campBound||v.storage||!validCampBounds(q.bounds)||!text(q.tent)||!text(q.crate)||q.tent===q.crate||!q.exit||!campExit(q)||!isCampCorner(q.bounds,r.where)||s.items[q.tent]&&s.items[q.tent].definitionId!=='camp_01'||s.items[q.crate]&&s.items[q.crate].definitionId!=='home_05'||camps.some(other=>other.tent===q.tent||other.crate===q.crate||touches(other.bounds,q.bounds,.25)))return false
   camps.push(q)
  }else{
   if(!text(c.plan)||!text(c.building)||!text(c.room)||!text(c.bed)||!text(c.exit)||v.definitionId!=='home_11'||v.bound!=='mounted-base-board'||v.storage?.kind!=='board'||buildings.has(c.building))return false
   buildings.add(c.building)
  }
 }
 for(const v of Object.values(s.items))if((v.storage?.kind==='board'||v.bound==='mounted-base-board'||v.bound===campBound)&&!s.baseClaims?.[v.id])return false
 for(const r of Object.values(s.roots))if(r.object===baseBoardRoot&&(r.contents.length!==1||!s.baseClaims?.[r.contents[0]]))return false
 return true
}
