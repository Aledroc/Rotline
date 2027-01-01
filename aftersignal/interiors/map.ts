import type {World} from '../sim.ts'
import {distance,type XY} from '../worldgen/spatial.ts'
import {outlinePath} from '../worldgen/shape.ts'
import {windowBoardHealth,isOpen,planAt,pointOf,sceneOf,traversable,type Scene,type Piece,type Position} from '../worldgen/scene.ts'
import {roleName} from '../worldgen/roles.ts'
import {centre,depth,local,width,world} from './geometry.ts'
import {interiorPath,pass} from './navigation.ts'
import type {Interior} from './model.ts'
import {zoneAt} from './layout.ts'

type Course={path:Position[],end:Position,stairs:boolean}
type Memo={from:Position,to:Position,course:Course}
const memory=new WeakMap<Interior,Memo>()
/** Route via the actual exit landing or a matching stair. Closed doors still require E.
 * Reuse the path while the player moves along its first unobstructed segment. */
export function guideTo(w:World,id:string,f:Interior,goal:Position):Course|undefined{
 const scene=sceneOf(w)!,p=w.players[id],plan=scene.plans.get(f.id)!
 const stairs=f.level!==(goal.level??0)
 const from={x:p.x,y:p.y,level:p.level}
 let end:Position={x:goal.x,y:goal.y,level:goal.level??0},outside:Position|undefined
 if(stairs){
  const step=Math.sign((goal.level??0)-f.level)
  const stairs=f.fixtures.filter(obj=>obj.link?.some(other=>scene.plans.get(other)?.level===f.level+step))
  const closest=stairs.sort((a,b)=>distance(a.stand,p)-distance(b.stand,p))[0]
  if(!closest)return
  end=closest.stand
 }else if(planAt(scene,goal)?.id!==f.id||plan.walls.some(e=>e.id===plan.entry&&distance(pointOf(e),goal)<.02)){
  const exit=f.goals.find(q=>q.id===plan.entry)
  if(!exit)return
  end=world(f.frame,exit.local,f.level)
  const wall=plan.walls.find(e=>e.id===plan.entry)!
  outside={...pointOf(wall),level:f.level}
 }
 const memo=memory.get(f)
 if(memo&&distance(memo.to,end)<.01&&(!outside||distance(p,end)>.6||memo.course.path.length===2)){
  const path=memo.course.path
  if(path.length>1&&distance(p,memo.from)<1.9){
   while(path.length>2&&pass(f,local(f.frame,p),local(f.frame,path[2])))path.splice(1,1)
   if(pass(f,local(f.frame,p),local(f.frame,path[1]))){
    path[0]=from
    return memo.course
   }
  }else if(!path.length&&distance(p,memo.from)<.65)return memo.course
 }
 const path=interiorPath(f,from,end)??[]
 if(outside&&path.length){
  if(distance(from,end)<.6)path.splice(1)
  path.push(outside)
 }
 const course={path,end:outside??end,stairs}
 memory.set(f,{from,to:end,course})
 return course
}

export function planMap(c:CanvasRenderingContext2D,w:World,id:string,scene:Scene,f:Interior,course?:Course,mapKey='M'){
 const W=c.canvas.width,H=c.canvas.height,p=w.players[id],plan=scene.plans.get(f.id)!
 const b=f.outline.bounds,ctr=centre(b),large=document.body.classList.contains('large'),size=large?22:16
 const left=34,top=108,wide=W-2*left,tall=H-top-85
 const k=Math.max(.2,Math.min(wide/(width(b)+1.2),tall/(depth(b)+1.2),64))
 const xy=(x:number,y:number)=>[W/2+(x-ctr.x)*k,top+tall/2-(y-ctr.y)*k]
 const screen=(q:XY)=>{const a=local(f.frame,q);return xy(a.x,a.y)}
 const pen=(shade:string,weight:number,points:number[][])=>{
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.strokeStyle=shade;c.lineWidth=weight;c.stroke()
 }
 const text=(x:number,y:number,value:string,font:number,color:string,max=W,align:CanvasTextAlign='left')=>{
  c.fillStyle=color;c.textAlign=align;c.font='600 '+font+'px Arial';c.fillText(value,x,y,max)
 }
 c.save()
 c.fillStyle='#17291f';c.fillRect(0,0,W,H)
 c.fillStyle='#2b4032';c.fillRect(left,top,wide,tall)
 c.strokeStyle='#ac9669';c.lineWidth=1;c.strokeRect(left,top,wide,tall)
 const zone=zoneAt(f,p)
 text(left,40,roleName(f.program.kind)+'    /    Этаж '+(f.level+1),size*1.35,'#f3edcd',W*.57)
 text(left,78,'Сейчас   ·   '+zone.label+(f.simplified?'    /    Открытая планировка':''),size,'#8bdcc5',W*.55)
 text(W-left,40,'ПЛАН ЭТАЖА     /     '+Math.round(width(b))+' × '+Math.round(depth(b))+' м',size*.84,'#94b6ae',W*.41,'right')
 // Native map-panel buttons occupy the top-right action row.
 c.save()
 c.beginPath();c.rect(left,top,wide,tall);c.clip()
 c.lineCap='round'
 outlinePath(c,f.outline.shape,xy)
 c.fillStyle=zone===f.zones[0]?'#416661':'#314447';c.fill('evenodd')
 c.save();c.clip('evenodd')
 for(const z of f.zones.slice(1)){
  const bounds=z.bounds
  const [x,y]=xy(bounds.left,bounds.top)
  c.fillStyle=z===zone?'#37615b':'#22373b'
  c.fillRect(x,y,width(bounds)*k,depth(bounds)*k)
  for(const ring of z.aprons??[]){outlinePath(c,[ring],xy);c.fill()}
 }
 if(k>=9){
  for(let x=Math.ceil(b.left);x<b.right;x++)pen('#e1edc913',1,[xy(x,b.bottom),xy(x,b.top)])
  for(let y=Math.ceil(b.bottom);y<b.top;y++)pen('#e1edc913',1,[xy(b.left,y),xy(b.right,y)])
 }
 c.restore()
 const exits:number[][]=[]
 function wall(e:Piece){
  const points=[screen(e.a),screen(e.b)]
  const door=e.kind==='door'||e.kind==='arch'
  if(door){
   const open=isOpen(w,e)
   const key=!!e.key&&!w.geo?.changes[e.id]?.unlocked
   pen(open?'#92edb9':key?'#f69274':'#ffb65c',open?2:5,points)
   if(!e.interior)exits.push(screen(pointOf(e)))
  }else pen(windowBoardHealth(w,e)>0?'#c89a64':e.kind==='window'||e.kind==='glass'?'#65bfd6':'#b0c1ae',e.interior?2.5:4,points)
 }
 for(const v of f.fixtures){
  if(w.geo?.changes[v.id]?.broken)continue
  if(!v.link&&!traversable(scene,w,p,v.face,'vision',v.id))continue
  const b=v.bounds,[x,y]=xy(b.left,b.top),h=depth(b)*k,d=width(b)*k
  c.fillStyle=v.link?'#8aa99c':v.binding?'#dfb976':'#66817e'
  c.fillRect(x,y,d,h)
  if(v.link)for(let j=1;j<8;j++){
   if(h>d)pen('#334547',1.4,[[x,y+h*j/8],[x+d,y+h*j/8]])
   else pen('#334547',1.4,[[x+d*j/8,y],[x+d*j/8,y+h]])
  }
 }
 for(const e of f.facade??plan.walls)wall(e)
 for(const e of f.walls)if(!e.facadeJamb)wall(e)
 if(course?.path.length){
  const points=course.path.map(screen)
  pen('#0e191ea4',6,points)
  c.setLineDash([6,6])
  pen('#ffcf7e',3,points)
  c.setLineDash([])
  const [x,y]=points.at(-1)!
  c.strokeStyle='#ffcf7e';c.lineWidth=2
  c.beginPath();c.arc(x,y,7,0,7);c.stroke()
 }
 const people=Object.entries(w.players).filter(([,h])=>h.online&&planAt(scene,h)===plan)
 const labels=f.zones[0].openKind?[f.zones[0],...f.zones.slice(1)]:f.zones.slice(1)
 for(const z of labels){
  const bounds=z.openKind?f.openBounds??z.bounds:z.bounds
  const {x:cx,y:cy}=z.openKind?local(f.frame,z.centre):centre(bounds)
  const [x,y]=xy(cx,cy),max=width(bounds)*k-10
  if(max<33||depth(bounds)*k<size+8)continue
  const words=z.label.split(' '),lines=words.length>1&&max<size*z.label.length*.55?words:[z.label]
  const longest=Math.max(...lines.map(v=>v.length))
  const font=Math.min(size,Math.max(10,max/(longest*.58)))
  if(lines.length*font*1.23>depth(bounds)*k-7)continue
  c.font='600 '+font+'px Arial'
  const span=Math.min(max,Math.max(...lines.map(v=>c.measureText(v).width)))
  const block=font*1.23*lines.length
  if(people.some(([,h])=>{const [u,v]=screen(h);return Math.abs(u-x)<span/2+12&&Math.abs(v-y)<block/2+4}))continue
  c.fillStyle='#172b24db';c.fillRect(x-span*.5-4,y-block/2,span+8,block)
  for(const [i,line] of lines.entries())text(x,y-block/2+font*(i*1.23+.94),line,font,z===zone?'#b5ddba':'#e4e9d8',span,'center')
 }
 for(const [x,y] of exits){
  c.strokeStyle='#f6d69d';c.lineWidth=2;c.strokeRect(x-6,y-6,12,12)
 }
 for(const [key,q] of people){
  const [x,y]=screen(q)
  c.beginPath();c.arc(x,y,key===id?7:5,0,7)
  c.fillStyle=key===id?'#ffc271':'#76ffe6';c.fill();c.strokeStyle='#142a29';c.lineWidth=2;c.stroke()
  if(key===id){c.strokeStyle='#ffdfa8';c.beginPath();c.arc(x,y,12,0,7);c.stroke()}
 }
 c.restore()
 if(W<1000){
  text(left,H-53,'□  Выход     ┄  Путь к цели     ▥  Лестница',Math.min(16,size),'#ffca85',W-2*left)
  text(left,H-28,'Голубой — стекло · Зелёный — открыто · Красный — замок',Math.min(15,size),'#b3d2c4',W-2*left)
 }else{
  text(left,H-44,'□  Выход      ┄  Путь к цели      ▥  Лестница',size,'#ffca85',(W-2*left)*.47)
  text(W-left,H-44,'Голубой — стекло    ·    Зелёный — открыто    ·    Красный — замок',size*.9,'#b3d2c4',(W-2*left)*.50,'right')
 }
 c.restore()
}
