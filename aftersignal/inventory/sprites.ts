import {catalog} from './catalog.ts'

let atlas:HTMLImageElement|undefined
const cells=new Map([...catalog.keys()].map((k,i)=>[k,i]))
export function drawDrop(c:CanvasRenderingContext2D,x:number,y:number,d:string,size:number){
 if(typeof Image==='undefined')return
 if(!atlas){
  atlas=new Image()
  atlas.src='/sheets/floor.png'
 }
 if(!atlas.complete||!atlas.naturalWidth)return
 const cell=cells.get(d)
 if(cell===undefined)return
 c.save()
 c.beginPath();c.ellipse(x,y,size*.38,size*.14,0,0,Math.PI*2);c.fillStyle='#08141788';c.fill()
 c.drawImage(atlas,cell%20*128,Math.floor(cell/20)*128,128,128,x-size*.5,y-size*.67,size,size)
 c.restore()
}
