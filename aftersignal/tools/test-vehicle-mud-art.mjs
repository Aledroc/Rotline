import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const original=await import('../worldgen/vehicle-art-baseline-mud.ts'),current={paintVehicle,paintRoadVehicle}
const W=490,H=350,zoom=35,kinds=['van',...roadKinds]
function draw(api,kind,view,condition,mud,extra={}){
 const g=createCanvas(W,H).getContext('2d'),visual={yaw:view*Math.PI/16,powered:false,condition,frontBody:condition,bodyMudBand:mud,...extra};if(kind==='van')api.paintVehicle(g,W/2,H*.70,zoom,0,visual);else api.paintRoadVehicle(g,W/2,H*.70,zoom,0,kind,visual);return g.getImageData(0,0,W,H).data
}
function diff(a,b){let changed=0,added=0;for(let i=0;i<a.length;i+=4){if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])changed++;if(!a[i+3]&&b[i+3])added++}return {changed,added}}
let cleanExact=0,partExact=0,views=0,maxAdded=0;const actual=[]
for(const kind of kinds){const checks=[];for(let i=0;i<8;i++){
 const view=i*4,old=draw(original,kind,view,100),clean=draw(current,kind,view,100),light=draw(current,kind,view,100,1),heavy=draw(current,kind,view,100,2)
 assert.equal(diff(old,clean).changed,0,kind+' original clean '+view);cleanExact++
 // Also preserve the just-accepted severe fold, light wear and all old
 // parts with no accumulated genuine mud.
 for(const c of [60,35]){assert.equal(diff(draw(original,kind,view,c),draw(current,kind,view,c)).changed,0,kind+' old damage band '+view+' '+c);cleanExact++}
 const one=diff(clean,light),two=diff(clean,heavy),graded=diff(light,heavy);maxAdded=Math.max(maxAdded,one.added,two.added)
 assert.equal(one.added+two.added,0,kind+' no extension of old silhouette '+view);checks.push([view,one.changed,two.changed,graded.changed]);views++
 }
 const best=checks.reduce((a,b)=>Math.min(a[1],a[2],a[3])>=Math.min(b[1],b[2],b[3])?a:b)
 assert(Math.min(best[1],best[2],best[3])>=20,kind+' actual distinct native clean/mud1/mud2 '+JSON.stringify(checks))
 const extra=kind==='van'?{hoodOpen:true,wheelLooks:[2,0,1,0]}:{openDoors:[0],wheelLooks:[2,0,1,0],headlights:{on:true,left:0,right:100,lit:2,generation:2},frontGlass:{condition:45,generation:1},windows:{[roadWindowSlots(kind)[0]]:{condition:44,open:false,generation:1}}}
 for(const view of [0,24]){const old=draw(original,kind,view,35,undefined,extra),clean=draw(current,kind,view,35,undefined,extra),dirty=draw(current,kind,view,35,2,extra);assert.equal(diff(old,clean).changed,0,kind+' exact independent clean damaged components');assert.equal(diff(clean,dirty).added,0,kind+' no new alpha over open/occupied hardware');partExact++}
 actual.push({kind,best,changedViews:checks.filter(v=>v[1]&&v[2]&&v[3]).length})
}
assert.equal(views,96);assert.equal(cleanExact,288);assert.equal(partExact,24)
console.log('ROTLINE_Q12_MUD_RASTER '+JSON.stringify({views,cleanExact,partExact,maxAdded,actual}))
