import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import {paintRoadVehicle} from '../worldgen/vehicle-art.ts'
import {roadKinds,roadPrototype} from '../worldgen/road-prototypes.ts'
import {roadWindowSlots} from '../worldgen/road-windows.ts'
import {roadRearGlassSlots,roadRearGlassArtKey} from '../worldgen/road-rear-glass.ts'
import {stockFrontGlass} from '../interiors/supplies.ts'
import {addRoot} from '../inventory/ledger.ts'
import {draw as stock,profiles} from '../inventory/profiles.ts'
import {defaultLook} from '../characters/catalog.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const base=process.env.ROTLINE_REAR_GLASS_BASELINE;assert.ok(base,'exact accepted source required');const original=await import(pathToFileURL(join(base,'worldgen/vehicle-art.ts')).href),oldStock=await import(pathToFileURL(join(base,'inventory/profiles.ts')).href),oldSupplies=await import(pathToFileURL(join(base,'interiors/supplies.ts')).href),oldLedger=await import(pathToFileURL(join(base,'inventory/ledger.ts')).href)
const actor={look:defaultLook,clothing:{coat:'wear_02',shirt:'wear_01',feet:'guard_12'}};const W=490,H=350,healthy={condition:100,generation:0},cracked={condition:45,generation:1},broken={condition:0,generation:2},missing={condition:0,generation:3,missing:true}
function pixels(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;return n}
function draw(art,kind,yaw,rearGlass,mode=0){const c=createCanvas(W,H).getContext('2d'),occupants=mode===1?Object.fromEntries(roadPrototype(kind).seats.slice(0,kind==='sedan'?2:undefined).map((_,i)=>[i,actor])):undefined;const variant=mode===2?{cargoOpen:true,steer:1,condition:49,wheelLooks:[2,0,1,0],frontGlass:broken,windows:{[roadWindowSlots(kind)[0]]:{condition:44,open:false,generation:1}}}:{};art(c,W/2,H*.70,35,0,kind,{yaw,powered:false,condition:83,occupants,rearGlass,...variant});return c.getImageData(0,0,W,H).data}
const CW=244,CH=180,sheet=createCanvas(4*CW,35+9*CH),g=sheet.getContext('2d');g.fillStyle='#283638';g.fillRect(0,0,sheet.width,sheet.height);g.fillStyle='#e7d8b8';g.font='bold 15px sans-serif';g.fillText('ROTLINE / NATIVE ACTUAL REAR GLASS / renderer study, not gameplay',16,22)
let exact=0,all=0
for(const kind of roadKinds){const slots=roadRearGlassSlots(kind),intact=Object.fromEntries(slots.map(k=>[k,healthy]));for(let n=0;n<8;n++){const yaw=n*Math.PI/4;for(let mode=0;mode<3;mode++){assert.equal(pixels(draw(original.paintRoadVehicle,kind,yaw,undefined,mode),draw(paintRoadVehicle,kind,yaw,intact,mode)),0,kind+' original healthy '+n+'/'+mode);exact++}}
 for(const slot of slots){let best=-1,view=0,openDiff=0;for(let n=0;n<8;n++){const yaw=n*Math.PI/4,d=pixels(draw(paintRoadVehicle,kind,yaw,intact),draw(paintRoadVehicle,kind,yaw,{[slot]:broken}));openDiff=Math.max(openDiff,pixels(draw(paintRoadVehicle,kind,yaw,intact,2),draw(paintRoadVehicle,kind,yaw,{[slot]:broken},2)));if(d>best){best=d;view=n}}
 const yaw=view*Math.PI/4,a=draw(paintRoadVehicle,kind,yaw,intact),b=draw(paintRoadVehicle,kind,yaw,{[slot]:cracked}),c=draw(paintRoadVehicle,kind,yaw,{[slot]:broken}),d=draw(paintRoadVehicle,kind,yaw,{[slot]:missing});assert.ok(pixels(a,b)>5&&pixels(b,c)>5&&pixels(c,d)>2&&openDiff>5,kind+' '+slot+' closed and actual opened gate attached damage');assert.equal(roadRearGlassArtKey(kind,{[slot]:{condition:100,generation:6}}),'');const row=all++
 for(const [i,state] of [healthy,cracked,broken,missing].entries()){const x=i*CW,y=33+row*CH;g.fillStyle='#414f48';g.fillRect(x+2,y+2,CW-4,CH-4);g.fillStyle='#e7d8b8';g.font='13px sans-serif';g.fillText(kind+' / '+slot+' / '+['intact','cracked','broken','removed'][i],x+8,y+18);paintRoadVehicle(g,x+CW/2,y+CH*.76,Math.min(31,83/roadPrototype(kind).bounds.halfLength),0,kind,{yaw,powered:false,condition:83,rearGlass:{[slot]:state}})}
 }
}
assert.equal(exact,264);assert.equal(all,9);let oldRows=0,frontRows=0;for(const p of Object.keys(profiles))for(let i=0;i<32;i++){const ctx={history:i%4===0?'looted':'normal',closed:!!(i%2),volume:180000,maxMass:150000,maxLength:1550,season:'autumn'};assert.deepEqual(stock('rear-stock-parity','fixture-'+i,p,ctx),oldStock.draw('rear-stock-parity','fixture-'+i,p,ctx),p+' original draw');oldRows++;if(p==='garage_shelf'||p==='garage_bulk'){const a={seed:'glass',serial:0,rev:0,items:{},roots:{}},b=structuredClone(a),ra=addRoot(a,'root','furniture','fixture',{capacityMl:180000,lengthMm:1550,maxLoadG:150000}),rb=oldLedger.addRoot(b,'root','furniture','fixture',{capacityMl:180000,lengthMm:1550,maxLoadG:150000});stockFrontGlass(a,'fixture-'+i,p,ctx,[ra]);oldSupplies.stockFrontGlass(b,'fixture-'+i,p,ctx,[rb]);assert.deepEqual(a,b);frontRows++}}
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'native-road-rear-glass-atlas.png'),sheet.toBuffer('image/png'))};console.log('264/264 previous healthy native rasters exact, 9 real independent rear panes visibly distinct including raised gates; '+oldRows+'/'+oldRows+' original draws, '+frontRows+'/'+frontRows+' exact prior front stock additions unchanged.')
