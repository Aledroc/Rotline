import {createCanvas} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {infectedRenderer} from '../infected/art.ts'
globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
const forms=['ordinary','fresh','limping','heavy','crawling','caller']
const names=['Ordinary','Fresh','Limping','Heavy','Crawling','Caller']
const cellW=108,cellH=112,left=125,top=39
const canvas=createCanvas(left+8*cellW,top+6*cellH),c=canvas.getContext('2d')
c.fillStyle='#283638';c.fillRect(0,0,canvas.width,canvas.height)
c.font='bold 15px sans-serif';c.fillStyle='#d9cbaa';c.fillText('ROTLINE / INFECTED / ORIGINAL VISUAL DIRECTION STUDY',18,24)
for(let d=0;d<8;d++){c.fillStyle='#a5ab9b';c.font='12px sans-serif';c.fillText(d*45+'°',left+d*cellW+40,37)}
for(const [row,form] of forms.entries()){
 c.font='bold 15px sans-serif';c.fillStyle='#d9cbaa';c.fillText(names[row],15,top+row*cellH+65)
 for(let d=0;d<8;d++){
  const ox=left+d*cellW,oy=top+row*cellH,art=infectedRenderer(),a=d*Math.PI/4
  const m={uid:'forms-'+form,x:10,y:10,hp:100,cool:0,form,level:0}
  art.observe([m],100)
  const moved={...m,x:10+Math.cos(a)*.12,y:10+Math.sin(a)*.12}
  art.observe([moved],101)
  c.fillStyle=(d+row)%2?'#46554c':'#414f48';c.fillRect(ox+2,oy+2,cellW-4,cellH-4)
  art.paint(c,moved,ox+cellW/2,oy+88,39,101,0,false)
 }
}
const out=process.env.MAP_OUT
if(out){mkdirSync(out,{recursive:true});writeFileSync(join(out,'infected-directions-atlas.png'),canvas.toBuffer('image/png'))}
console.log('Rotline visual atlas: six original forms, eight directions, 48 visible samples')
