import {roleName,labels} from './role-labels.ts'
import type {Plan} from './scene.ts'
/** Compact semantic receipt aligned with the existing overview polygon.
 * No new location or inferred facility: use only the native Plan uses.
 * ? marks an approximate assigned POI; ~ is a generated fill building. */
export function mapPurposeCode(p:Plan){
 const known=p.uses.filter(u=>u.kind!=='unknown'&&Object.hasOwn(labels,u.kind)),codes:string[]=[]
 const seen=new Set<string>()
 for(const u of known){
  if(seen.has(u.kind))continue
  seen.add(u.kind)
  const inferred=u.source!=='building'&&u.confidence<.99
  codes.push((inferred?'?':'')+u.kind)
  if(codes.length===2)break
 }
 if(!codes.length&&p.kind!=='unknown'&&Object.hasOwn(labels,p.kind))codes.push(p.kind)
 return (p.synthetic?'~':'')+(codes.join('|')||'unknown')
}
export function mapPurposeLabel(code:string|undefined){
 if(!code||code==='unknown')return 'Здание · назначение неизвестно'
 const generated=code.startsWith('~'),names=(generated?code.slice(1):code).split('|').slice(0,2).map(key=>{
  const inferred=key.startsWith('?'),kind=inferred?key.slice(1):key
  if(kind==='unknown'||!Object.hasOwn(labels,kind))return 'Здание · назначение неизвестно'
  return roleName(kind)+(inferred?' (предп.)':'')
 })
 return names.join(' / ')+(generated?' · сгенерировано':'')
}
