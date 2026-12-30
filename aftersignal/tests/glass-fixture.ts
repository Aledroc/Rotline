import assert from 'node:assert/strict'
import {shotClear} from '../combat/raycast.ts'
import {floorOf} from '../interiors/layout.ts'
import {clear,type World} from '../sim.ts'
import {setOpen,type Piece,type Scene} from '../worldgen/scene.ts'

/** Pick a real generated pane with unobstructed, walkable points on both sides. */
export function paneFixture(w:World,scene:Scene,kind:'window'|'glass'){
 for(const plan of scene.map.plans){
  const walls=kind==='window'?plan.walls:floorOf(scene,plan)?.walls??[]
  for(const piece of walls.filter(e=>e.kind===kind)){
   const dx=piece.b.x-piece.a.x,dy=piece.b.y-piece.a.y,n=Math.hypot(dx,dy)
   if(n<.8)continue
   const mid={x:(piece.a.x+piece.b.x)/2,y:(piece.a.y+piece.b.y)/2}
   for(const sign of [-1,1]){
    const from={x:mid.x+sign*dy/n*1.5,y:mid.y-sign*dx/n*1.5,level:piece.level}
    const to={x:mid.x-sign*dy/n*1.5,y:mid.y+sign*dx/n*1.5,level:piece.level}
    if(clear(w,from)&&clear(w,to)&&shotClear(w,from,to))return {piece,from,to,mid}
   }
  }
 }
 assert.fail('Не найдено доступное стекло: '+kind)
}

export function syntheticPiece(id:string,kind:'wall'|'window',x:number,low:number,high:number):Piece & {bounds:{left:number,right:number,bottom:number,top:number}}{
 return {id,owner:'test',kind,level:0,a:{x,y:low},b:{x,y:high},bounds:{left:x,right:x,bottom:low,top:high}}
}

export function doorFixture(w:World,scene:Scene){
 for(const plan of scene.map.plans)for(const piece of plan.walls.filter(e=>e.kind==='door')){
  const dx=piece.b.x-piece.a.x,dy=piece.b.y-piece.a.y,n=Math.hypot(dx,dy)
  if(n<.8)continue
  const mid={x:(piece.a.x+piece.b.x)/2,y:(piece.a.y+piece.b.y)/2}
  for(const sign of [-1,1]){
   const from={x:mid.x+sign*dy/n*1.5,y:mid.y-sign*dx/n*1.5,level:piece.level}
   const to={x:mid.x-sign*dy/n*1.5,y:mid.y+sign*dx/n*1.5,level:piece.level}
   setOpen(w,piece,true)
   if(!clear(w,from)||!clear(w,to)||!shotClear(w,from,to))continue
   setOpen(w,piece,false)
   if(!shotClear(w,from,to))return {piece,from,to}
  }
 }
 assert.fail('Не найдена подходящая дверь')
}
