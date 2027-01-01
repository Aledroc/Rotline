import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
import {paintVehicle,paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_STEER_BASELINE;assert.ok(base,'exact accepted source required for neutral parity')
const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href)
const kinds=['van',...roadKinds],W=440,H=290
function draw(art,kind,cam,yaw,steer){
 const g=createCanvas(W,H).getContext('2d');const v={powered:true,yaw,condition:83,frontBody:100,...(steer===undefined?{}:{steer})}
 if(kind==='van')art.paintVehicle(g,W/2,H*.70,35,cam,v);else art.paintRoadVehicle(g,W/2,H*.70,35,cam,kind,v)
 return g.getImageData(0,0,W,H).data
}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
const current={paintVehicle,paintRoadVehicle},cellW=260,cellH=112,left=146,top=46,sheet=createCanvas(left+cellW*3,top+cellH*kinds.length),g=sheet.getContext('2d')
g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE FRONT AXLE / COMPONENT RENDER (not gameplay)',16,24)
for(const [i,label] of ['Steering left','Neutral / exact','Steering right'].entries())g.fillText(label,left+i*cellW+12,42)
let exact=0
for(const [row,kind] of kinds.entries()){
 let leftViews=0,rightViews=0,distinctViews=0,maxPixels=0
 for(const yaw of [0,Math.PI/4])for(let cam=0;cam<4;cam++){
  const a=draw(original,kind,cam,yaw),n=draw(current,kind,cam,yaw,0),l=draw(current,kind,cam,yaw,-1),r=draw(current,kind,cam,yaw,1)
  assert.equal(pixels(a,n),0,`${kind} original neutral camera ${cam} yaw ${yaw}`);exact++
  const lp=pixels(n,l),rp=pixels(n,r),lr=pixels(l,r)
  if(lp>10)leftViews++;if(rp>10)rightViews++;if(lr>10)distinctViews++;maxPixels=Math.max(maxPixels,lp,rp)
 }
 assert.ok(leftViews>=2&&rightViews>=2&&distinctViews>=2,`${kind} front wheel variants must be visibly distinct: ${leftViews}/${rightViews}/${distinctViews}`)
 const y=top+row*cellH;g.fillStyle='#d9cbaa';g.font='bold 13px sans-serif';g.fillText(kind,12,y+27);g.font='12px sans-serif';g.fillText(`${maxPixels} px max`,12,y+49)
 for(const [col,steer] of [-1,0,1].entries()){
  const x=left+col*cellW;g.fillStyle=col===1?'#46554c':'#414f48';g.fillRect(x+2,y+2,cellW-4,cellH-4)
  const v={powered:true,yaw:0,condition:83,frontBody:100,steer},z=kind==='van'?28:Math.min(28,85/roadPrototype(kind).bounds.halfLength)
  if(kind==='van')paintVehicle(g,x+cellW*.5,y+cellH*.68,z,0,v);else paintRoadVehicle(g,x+cellW*.5,y+cellH*.68,z,0,kind,v)
 }
 console.log('native tyre bands',kind,'visible L/N, R/N, L/R',leftViews,rightViews,distinctViews,'max changed pixels',maxPixels)
}
assert.equal(exact,96)
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'wheel-steering-native-atlas.png'),sheet.toBuffer('image/png'))}
console.log('All 12 native vehicles × 8 views: 96/96 pixel-exact original neutral, distinct left/right tyre bands.')
