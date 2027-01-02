import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
// Exact accepted parent is placed beside current source by the isolated CI.
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const original=await import('../worldgen/vehicle-art-baseline-q12.ts'),current={paintVehicle,paintRoadVehicle}
const W=490,H=350,zoom=35,conditions=[83,60,35],civil=roadKinds.filter(k=>k!=='sedan')
assert.equal(civil.length,10)
function draw(api,kind,view,condition,extra={}){
 const c=createCanvas(W,H).getContext('2d'),yaw=view*Math.PI/16,visual={yaw,powered:false,condition,frontBody:condition,...extra}
 if(kind==='van')api.paintVehicle(c,W/2,H*.70,zoom,0,visual)
 else api.paintRoadVehicle(c,W/2,H*.70,zoom,0,kind,visual)
 return c.getImageData(0,0,W,H).data
}
function difference(a,b){let changed=0,added=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;if(!a[i+3]&&b[i+3])added++}return {changed,added}}
let red=0,exact=0,oldSpecial=0,variantExact=0,changedViews=0,maxAdded=0;const actual=[]
for(const kind of civil){
 const views=(kind==='hatchback'||kind==='boxtruck')?Array.from({length:32},(_,i)=>i):Array.from({length:8},(_,i)=>i*4),results=[]
 for(const view of views){
  const [oh,om,os]=conditions.map(n=>draw(original,kind,view,n)),[nh,nm,ns]=conditions.map(n=>draw(current,kind,view,n))
  assert.equal(difference(om,os).changed,0,kind+' exact parent red mild==severe '+view);red++
  assert.equal(difference(oh,nh).changed,0,kind+' old healthy '+view);exact++
  assert.equal(difference(om,nm).changed,0,kind+' old mild '+view);exact++
  const d=difference(os,ns);maxAdded=Math.max(maxAdded,d.added)
  assert.equal(d.added,0,kind+' new paint must not project outside original body silhouette '+view+' '+JSON.stringify(d))
  changedViews+=Number(d.changed>0);results.push([view,d.changed])
 }
 const best=results.reduce((a,b)=>a[1]>b[1]?a:b)
 assert(best[1]>=24,kind+' real visible severe metal at native zoom '+JSON.stringify(results))
 // Real representative independent component combinations, not invented
 // glass/lamp/wheel damage from global body condition. A raised panel
 // must not receive the closed-bonnet fold; the door cut retains its geometry.
 const variant=[{serviceOpen:true},{openDoors:[0],wheelLooks:[2,0,1,0],headlights:{on:true,left:0,right:100,lit:2,generation:2},frontGlass:{condition:45,generation:1},windows:{[roadWindowSlots(kind)[0]]:{condition:44,open:false,generation:1}}}]
 for(const v of variant)for(const view of [0,24]){
  for(const n of [83,60]){assert.equal(difference(draw(original,kind,view,n,v),draw(current,kind,view,n,v)).changed,0,kind+' independent healthy/mild component raster');variantExact++}
  const d=difference(draw(original,kind,view,35,v),draw(current,kind,view,35,v));assert.equal(d.added,0,kind+' severe open panel/door must remain within original silhouette')
 }
 actual.push({kind,views:views.length,bestView:best[0],maxChanged:best[1],changedViews:results.filter(x=>x[1]>0).length})
}
for(const kind of ['van','sedan'])for(let i=0;i<8;i++)for(const n of [100,85,35]){
 assert.equal(difference(draw(original,kind,i*4,n),draw(current,kind,i*4,n)).changed,0,kind+' original specialized body all bands '+i+' '+n);oldSpecial++
}
console.log('ROTLINE_Q12_SEVERE_BODY_RASTER '+JSON.stringify({red,exact,oldSpecial,variantExact,changedViews,maxAdded,actual}))
assert.equal(red,128);assert.equal(exact,256);assert.equal(oldSpecial,48);assert.equal(variantExact,80)
