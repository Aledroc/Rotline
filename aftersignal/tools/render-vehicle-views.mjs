import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {paintVehicle,vanBounds} from '../worldgen/vehicle-art.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const cellW=190,cellH=150,left=100,top=39
const canvas=createCanvas(left+4*cellW,top+4*cellH),c=canvas.getContext('2d')
c.fillStyle='#283638';c.fillRect(0,0,canvas.width,canvas.height)
c.font='bold 15px sans-serif';c.fillStyle='#d9cbaa';c.fillText('ROTLINE / VAN / COMPONENT VIEW STUDY (4.8 × 2.08 m)',18,24)
for(let state=0;state<2;state++)for(let d=0;d<8;d++){
 const col=d%4,row=state*2+Math.floor(d/4),ox=left+col*cellW,oy=top+row*cellH
 c.fillStyle=(d+row)%2?'#46554c':'#414f48';c.fillRect(ox+2,oy+2,cellW-4,cellH-4)
 c.fillStyle='#ccbfa7';c.font='13px sans-serif';c.fillText(d*45+'°',ox+8,oy+19)
 if(col===0&&d%4===0){c.fillStyle='#d9cbaa';c.fillText(state?'Powered':'Unpowered',15,oy+23)}
 paintVehicle(c,ox+cellW/2,oy+100,23,0,{powered:!!state,yaw:d*Math.PI/4})
}
if(process.env.MAP_OUT){mkdirSync(process.env.MAP_OUT,{recursive:true});writeFileSync(join(process.env.MAP_OUT,'van-eight-views.png'),canvas.toBuffer('image/png'))}
console.log('Van visual atlas',vanBounds,'8 views × 2 states')
