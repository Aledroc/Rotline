import {stream} from '../worldgen/spatial.ts'
import {axis,inShape,leftNormal,offset} from '../worldgen/shape.ts'
import {pointOf,type Piece,type Plan} from '../worldgen/scene.ts'
import {zoneAt} from './layout.ts'
import type {Interior,Partition,Zone} from './model.ts'
import type {Surface} from './presets.ts'
export type Finish={id:string,floor:string,seam:string,pale:string,pattern:'plank'|'tile'|'sheet'|'concrete'|'carpet',step:number,
 wall:string,shade:string,lower:string,lowerShade:string,trim:string,wallPattern:'paper'|'tile'|'panel'|'paint'}
const finish=(id:string,floor:string,seam:string,pale:string,pattern:Finish['pattern'],step:number,wall:string,shade:string,lower:string,lowerShade:string,trim:string,wallPattern:Finish['wallPattern']):Finish=>({id,floor,seam,pale,pattern,step,wall,shade,lower,lowerShade,trim,wallPattern})
/** Original muted finishes. Each role owns a small palette of believable
 * materials; choices are stable by room ID and never regenerated per frame. */
const palettes:Record<Surface,Finish[]>={
 home:[
  finish('oak-paper','#a78462','#564336','#e7cb9d','plank',.30,'#c4b89a','#8e8f7b','#9a876d','#6c7064','#d0b996','paper'),
  finish('pine-painted','#b6a07a','#655d48','#ead8b1','plank',.34,'#aaaf9d','#748680','#879889','#58766e','#d6d1ad','panel'),
  finish('olive-lino','#8f9c80','#4f685f','#cdd5ac','sheet',1.8,'#c8c3a7','#919c89','#9f9e83','#687d70','#e3d9b4','paper'),
  finish('old-board','#93745d','#4d4237','#c6ad88','plank',.27,'#a7a59a','#75847c','#847e6e','#596a62','#c0b99a','paint')],
 wet:[
  finish('blue-ceramic','#8da9a6','#496a70','#d0e4d6','tile',.5,'#b6c8b8','#839e95','#859f9b','#52797a','#d2e1c7','tile'),
  finish('cream-ceramic','#b5b5a0','#646f63','#e4dabd','tile',.55,'#d1ceb7','#919f93','#a6b4a0','#6c8a80','#e5e0c6','tile'),
  finish('grey-porcelain','#919f9a','#506762','#c9d5c6','tile',.42,'#a8b5ab','#748e86','#819890','#59796f','#cbd6b9','tile')],
 public:[
  finish('shop-terrazzo','#aaa798','#686c62','#ddd4ba','tile',.92,'#c6c0a6','#8d998a','#9aab98','#657b75','#d6c9a1','panel'),
  finish('ivory-grid','#bab5a0','#73796c','#e7dfc2','tile',.72,'#c7ccbb','#839d94','#8ca79b','#587c77','#dbd9be','tile'),
  finish('worn-lino','#9b9e86','#55675c','#cfd2aa','sheet',1.7,'#b5b4a0','#859589','#a5a58b','#687b71','#d5c9a4','paint')],
 service:[
  finish('work-concrete','#818c87','#465650','#b0bba4','concrete',2.6,'#a6aaa0','#657973','#73877d','#4f6a62','#c5b98f','paint'),
  finish('work-oxide','#929388','#575a50','#c5bd9e','concrete',2.4,'#b0aa97','#7b897e','#969378','#626b59','#c3af83','panel'),
  finish('shopfloor','#788d86','#405952','#adbfab','tile',.9,'#a9b5a6','#69867d','#759286','#52766b','#c6ccb0','paint')],
 medical:[
  finish('clinic-mint','#9cb7ab','#567c78','#d0e6d2','tile',.62,'#c1d2bf','#88a39a','#8cae99','#618e81','#dbe5c9','tile'),
  finish('clinic-cream','#b9c5b1','#647e71','#e4e5ce','sheet',1.4,'#cbd3bd','#91a597','#a0b9a2','#729283','#e4e0c5','panel')],
 office:[
  finish('office-lino','#a2a18a','#5d6b60','#d8d2b2','sheet',1.8,'#c0bfaa','#8b9b8c','#9ca090','#667e72','#d6d0af','paper'),
  finish('office-weave','#858e79','#56695c','#bcc6a4','carpet',1.2,'#b7c0ae','#7c9387','#91a395','#607d72','#ceceb0','panel'),
  finish('office-wood','#a99576','#655c49','#dfcba4','plank',.32,'#c5bca4','#8c9b8a','#a19d82','#6c7b70','#dfd1ae','paint')],
 garden:[
  finish('utility-stone','#8b977b','#51614f','#cdd5ac','concrete',1.8,'#a6aa91','#798b7b','#899a80','#627e6c','#bfcba1','paint'),
  finish('utility-board','#9d9875','#625b48','#cfc7a1','plank',.4,'#b7b9a0','#80917e','#98a28a','#718675','#cdd0ad','panel')]
}
const chosen=new WeakMap<Zone,Finish>()
export function roomFinish(z:Zone):Finish{
 let value=chosen.get(z);if(value)return value
 const entries=palettes[z.floor],pick=stream('rotline-interior-finish-v1',z.openKind??z.kind,z.id)()
 value=entries[Math.floor(pick*entries.length)];chosen.set(z,value);return value
}
const wallCache=new WeakMap<Interior,WeakMap<Piece,Finish>>()
/** Only solid visible interior wall segments get decor. Adjacent real room
 * determines palette; no new geometry, doorway, window or active interaction. */
export function wallFinish(f:Interior,p:Plan,s:Piece):Finish{
 let cache=wallCache.get(f);if(!cache){cache=new WeakMap();wallCache.set(f,cache)}
 let value=cache.get(s);if(value)return value
 const room=s.interior?f.zones.find(z=>z.id===(s as Partition).room):undefined
 let adjacent=room
 if(!adjacent){
  const mid=pointOf(s),n=leftNormal(axis(s.a,s.b)),one=offset(mid,n,.35),two=offset(mid,n,-.35)
  adjacent=zoneAt(f,inShape(one,p.shape)?one:two)
 }
 value=roomFinish(adjacent??f.zones[0]);cache.set(s,value);return value
}
