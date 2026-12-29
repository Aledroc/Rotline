import {createCanvas,loadImage,Path2D} from '@napi-rs/canvas'
import {writeFileSync,mkdirSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {figure,pivot,vertical,dyes,paintPerson} from '../characters/rig.ts'
import {shapes} from '../characters/shapes.ts'
import {defaultLook,outfit} from '../characters/catalog.ts'

globalThis.Path2D=Path2D
const dir='assets/svg/hero',registry=JSON.parse(readFileSync('assets.json'))
const write=process.argv.includes('--write')
const a=defaultLook,kit=outfit(a)
const hash=v=>createHash('sha256').update(v).digest('hex')
function save(file,raw){
 const path=join(dir,file).replaceAll('\\','/'),sha256=hash(raw)
 if(write){
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,raw)
  if(path.endsWith('.svg'))registry[path]={source:'tools/actor-art.mjs + characters/rig.ts + characters/shapes.ts',rights:'original',sha256}
 }else assert.equal(readFileSync(path,'utf8'),raw,path+' • npm run art:hero')
 return path
}
const base=dyes(a,kit)
function svgPath([tone,d,border]){
 if(!base[tone])throw Error('Цвет '+tone)
 const color=base[tone]
 const opacity=color.length>7?' fill-opacity="'+(parseInt(color.slice(7,9),16)/255).toFixed(3)+'"':''
 return '<path data-tone="'+tone+'" fill="'+color.slice(0,7)+'"'+opacity+(border?' stroke="#182127" stroke-width="'+border+'"':'')+' d="'+d+'"/>'
}
const header=(size=192)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+size+'" height="'+size+'" viewBox="0 0 '+size+' '+size+'" stroke-linejoin="round" stroke-linecap="round">\n'
const source=header(1152)+Object.entries(shapes).map(([id,paths],i)=>
 '<g id="hero_parts_'+id+'" transform="translate('+(i%8*144+54)+' '+(Math.floor(i/8)*144+82)+')">'+paths.map(svgPath).join('')+'</g>\n').join('')+'</svg>\n'
save('parts.svg',source)
const poses=[],reps=new Set()
function render(turn,walk,step,crouch,hold,gear=kit,look=a){
 const pose={turn,walk,step,time:step*3.6,crouch,hold}
 const groups=figure(look,gear,pose)
 return header()+groups.map(({id,x,y,sx,sy,rotation},i)=>{
  const transform='translate('+x+' '+y+') rotate('+(rotation*180/Math.PI).toFixed(4)+') scale('+sx+' '+sy+')'
  return '<g id="hero_'+turn+'_'+id+'_'+i+'" transform="'+transform+'">'+shapes[id].map(svgPath).join('')+'</g>'
 }).join('\n')+'\n</svg>\n'
}
const pad=6
const image=createCanvas(8*192,6*192),g=image.getContext('2d')
const sample=createCanvas(192,192),c=sample.getContext('2d')
let recorded=0
for(let turn=0;turn<8;turn++){
 const raw=render(turn,0,0,0),path=save('turn-'+turn+'/main.svg',raw)
 poses.push(path)
 const sprite=await loadImage(Buffer.from(raw))
 assert.equal(sprite.width,192)
 c.clearRect(0,0,192,192);c.drawImage(sprite,0,0)
 reps.add(hash(c.getImageData(0,0,192,192).data))
 for(let i=0;i<6;i++){
  const custom={...a,hair:i,beard:i%4,face:i%4,build:i%3,skin:i,hairColor:(i+1)%7,topColor:i,pantsColor:(i+1)%6,top:i%4}
  const gear={...outfit(custom),...[{}, {},{}, {vest:'guard_14',head:'guard_01'}, {eyes:'guard_03',pouch:'carry_07'}, {coat:'wear_09',head:'guard_02',gloves:'guard_09'}][i]}
  const pos={turn,time:.5,step:turn/8,walk:i===1?1:0,crouch:i===2?1:0,hold:i===3?'power_05':i===4?'ranged_01':i===5?'melee_01':undefined}
  g.fillStyle=(turn+i)%2?'#627371':'#95a79c'
  g.fillRect(turn*192,i*192,192,192)
  if(!i)g.drawImage(sprite,turn*192,0)
  else paintPerson(g,turn*192+pivot.x,i*192+pivot.y,vertical,custom,gear,pos)
  for(let j=0;j<4;j++){
   c.clearRect(0,0,192,192)
   paintPerson(c,pivot.x,pivot.y,vertical,custom,gear,{...pos,step:j/4})
   const data=c.getImageData(0,0,192,192).data
   let count=0
   for(let k=3;k<data.length;k+=4)if(data[k]>4){
    count++
    const x=(k>>2)%192,y=Math.floor((k>>2)/192)
    assert.ok(x>=pad&&x<192-pad&&y>=pad&&y<192-pad,[turn,i,x,y].join(' '))
   }
   assert.ok(count>1300)
   recorded++
  }
 }
}
assert.equal(reps.size,8,'Различие восьми ракурсов')
save('rig.json',JSON.stringify({pivot,size:192,revision:1,vertical,rights:'original',parts:Object.keys(shapes),poses},null,1)+'\n')
if(write)writeFileSync('assets.json',JSON.stringify(registry,null,2)+'\n')
if(process.env.MAP_OUT)writeFileSync(join(process.env.MAP_OUT,'hero-turns.png'),image.toBuffer('image/png'))
console.log('Герой •',reps.size,'направлений ·',recorded,'проб растеризации ·',Object.keys(shapes).length,'векторных деталей')
