import type {Ledger} from './model.ts'
export type BaseRole='main'|'post'
export type BaseClaim={board:string,owner:string,role:BaseRole,plan:string,building:string,room:string,bed:string,exit:string,rev:number}
export const baseBoardRoot='base-board'
export const baseClaimOptions=['base-main','base-post','base-inspect','base-release'] as const
export type BaseClaimOption=typeof baseClaimOptions[number]
export const baseClaimOption=(v:unknown):v is BaseClaimOption=>typeof v==='string'&&(baseClaimOptions as readonly string[]).includes(v)
export const baseRoleLabel=(role:BaseRole)=>role==='main'?'Главная база':'Пост'
export type BaseClaimView={role:BaseRole,own:boolean,releaseBlocked?:string}
export type BaseClaimsView={main:boolean,ownMain:boolean,posts:number,boards:Record<string,BaseClaimView>}
export function claimView(s:Ledger,id:string,visibleIds:Iterable<string>):BaseClaimsView|undefined{
 const claims=Object.values(s.baseClaims??{}),main=claims.find(c=>c.role==='main'),posts=claims.filter(c=>c.role==='post').length,boards:Record<string,BaseClaimView>={}
 let related=claims.some(c=>c.owner===id)
 for(const itemId of visibleIds){if(s.items[itemId]?.definitionId==='home_11')related=true;const c=s.baseClaims?.[itemId];if(c)boards[itemId]={role:c.role,own:c.owner===id,...(c.role==='main'&&posts?{releaseBlocked:'Сначала снимите доски обслуживаемых постов'}:{})}}
 return related?{main:!!main,ownMain:main?.owner===id,posts,boards}:undefined
}
/** Ledger structural invariant, independent of temporary room/exit damage. */
export function validBaseClaims(s:Ledger){
 const rows=Object.entries(s.baseClaims??{}),main=rows.filter(([,v])=>v?.role==='main'),posts=rows.filter(([,v])=>v?.role==='post')
 if(rows.length>3||main.length>1||posts.length>2||posts.length&&(!main.length||posts.some(([,v])=>v.owner!==main[0][1].owner))||new Set(rows.map(([,v])=>v?.building)).size!==rows.length)return false
 const text=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=250
 for(const [id,c] of rows){const v=s.items[id],r=v&&s.roots[v.parent]
  if(!c||id!==c.board||!text(c.owner)||!text(c.plan)||!text(c.building)||!text(c.room)||!text(c.bed)||!text(c.exit)||!Number.isSafeInteger(c.rev)||c.rev<1||c.role!=='main'&&c.role!=='post'||v?.definitionId!=='home_11'||v.bound!=='mounted-base-board'||v.storage?.kind!=='board'||r?.kind!=='ground'||r.object!==baseBoardRoot||r.owner||r.contents.length!==1||!r.where||r.where.track)return false
 }
 for(const v of Object.values(s.items))if((v.storage?.kind==='board'||v.bound==='mounted-base-board')&&!s.baseClaims?.[v.id])return false
 for(const r of Object.values(s.roots))if(r.object===baseBoardRoot&&(r.contents.length!==1||!s.baseClaims?.[r.contents[0]]))return false
 return true
}
