import {outlinePath} from './worldgen/shape.ts'
import {distance,type XY} from './worldgen/spatial.ts'
import {floorAt,type Overview,type Scene} from './worldgen/scene.ts'
import type {World} from './sim.ts'
import {localNames} from './worldgen/scenario.ts'
import type {Directions} from './worldgen/transport.ts'
import {worldCode} from './worldgen/catalog.ts'

type Context=CanvasRenderingContext2D
const atlasCache=new WeakMap<Overview,HTMLCanvasElement>()
/** Draw static overview once per snapshot. This is deliberately separate from collision layers. */
export function paintAtlas(c:Context,map:Overview){
 const {left,bottom,right,top}=map.header.bounds
 const project=(x:number,y:number)=>[x-left,top-y]
 c.fillStyle='#293b31';c.fillRect(0,0,right-left,top-bottom)
 for(const [areas,colour] of [[map.green,'#3b523b'],[map.water,'#386169']] as const){
  c.fillStyle=colour
  for(const area of areas){outlinePath(c,area,project);c.fill('evenodd')}
 }
 c.save()
 c.lineCap='round';c.lineJoin='round'
 for(const layer of [-1,0,1]){
  for(const [x,y,u,v,width,level] of map.paths){
   if(Math.sign(level)!==layer)continue
   c.beginPath()
   c.moveTo(x-left,top-y);c.lineTo(u-left,top-v)
   c.lineWidth=Math.max(2,width)
   c.strokeStyle=layer<0?'#344d50':layer>0?'#a9afa0':width>=7?'#89907d':'#5c7069'
   c.setLineDash(layer<0?[8,6]:[])
   c.stroke()
  }
 }
 c.restore()
 c.fillStyle='#a6b08b'
 for(const p of map.footprints){
  outlinePath(c,p,project);c.fill('evenodd')
 }
 c.beginPath()
 for(let n=0;n<=2048;n+=128){
  c.moveTo(n,0);c.lineTo(n,2048);c.moveTo(0,n);c.lineTo(2048,n)
 }
 c.strokeStyle='#e7e6cc16';c.lineWidth=1.5;c.stroke()
}
function sheet(c:Context,map:Overview){
 let canvas=atlasCache.get(map)
 if(!canvas){
  canvas=document.createElement('canvas')
  canvas.width=2048;canvas.height=2048
  const ctx=canvas.getContext('2d')
  if(!ctx){paintAtlas(c,map);return}
  paintAtlas(ctx,map)
  atlasCache.set(map,canvas)
 }
 c.drawImage(canvas,0,0)
}
export function previewPoint(x:number,y:number,quarter:number,zoom:number,centre:XY){
 const k=zoom*600/2048,a=quarter*Math.PI/2,dx=(x-300)/k,dy=(y-300)/k
 return {x:centre.x+dx*Math.cos(a)+dy*Math.sin(a),y:centre.y+dx*Math.sin(a)-dy*Math.cos(a)}
}
export function paintPreview(c:Context,map:Overview,quarter:number,zoom:number,centre:XY={x:1024,y:1024},selection?:{index:number,near:XY}){
 c.save()
 c.clearRect(0,0,600,600)
 c.translate(300,300)
 c.rotate(Math.PI*quarter/2)
 c.scale(zoom*600/2048,zoom*600/2048)
 c.translate(-centre.x,-(2048-centre.y))
 if(zoom>7)paintAtlas(c,map);else sheet(c,map)
 if(selection&&map.footprints[selection.index]){
  outlinePath(c,map.footprints[selection.index],(x,y)=>[x,2048-y])
  c.strokeStyle='#ebc67e';c.lineWidth=4/(zoom*600/2048);c.stroke()
  const q=selection.near,r=5/(zoom*600/2048)
  c.fillStyle='#ffc473';c.strokeStyle='#26362b';c.lineWidth=2/(zoom*600/2048)
  c.beginPath();c.arc(q.x,2048-q.y,r,0,Math.PI*2);c.fill();c.stroke()
 }
 c.restore()
 c.save()
 c.strokeStyle='#f6c074';c.lineWidth=2
 c.strokeRect(1,1,598,598)
 c.fillStyle='#152727e8';c.fillRect(14,14,140,38)
 c.fillStyle='#f4ddbb';c.textAlign='left';c.font='bold 17px monospace'
 c.fillText(['Север ↑','Север →','Север ↓','Север ←'][(quarter%4+4)%4],27,39)
 c.fillStyle='#152727e8';c.fillRect(14,544,172,40)
 c.fillStyle='#fff0c8';c.fillText(Math.round(512/zoom)+' м',25,568)
 c.fillRect(25,575,150,2);c.fillRect(25,569,2,8);c.fillRect(173,569,2,8)
 
 c.restore()
}

export const mapView={zoom:1,x:0,y:0,directions:undefined as Directions|undefined}
export function zoomMap(amount:number){
 mapView.zoom=Math.max(1,Math.min(8,mapView.zoom*Math.exp(-amount*.002)))
 if(mapView.zoom===1)mapView.x=mapView.y=0
}
export const mapPanelWidth=(w:number,large:boolean)=>Math.min(360,Math.max(240,Math.round(w*(large?.4:.29))))
export function gameMap(c:Context,w:World,scene:Scene,player:string,goal:number,mapKey='M'){
 const W=c.canvas.width,H=c.canvas.height,p=w.players[player]
 const font=document.body.classList.contains('large')?22:16
 const side=mapPanelWidth(W,document.body.classList.contains('large')),margin=W<900?12:20
 const {map}=scene,h=map.header,dirs=mapView.directions
 if(dirs)goal=dirs.target
 const usable=W-side-margin*3,height=H-margin*2-30
 const k=Math.min(usable,height)/2048*mapView.zoom
 const centre=(n:number)=>Math.max(0,Math.min(2048,n))
 const origin=h.terrain==='training'?{x:995,y:961}:p
 const cx=mapView.zoom>1?centre(origin.x-mapView.x/k):1024,cy=mapView.zoom>1?centre(origin.y+mapView.y/k):1024
 const X=(x:number)=>margin+usable/2+(x-cx)*k
 const Y=(y:number)=>margin+height/2+(cy-y)*k
 c.save()
 c.fillStyle='#17291f';c.fillRect(0,0,W,H)
 c.fillStyle='#324b37';c.fillRect(margin,margin,usable,height)
 c.strokeStyle='#ac9669';c.lineWidth=1;c.strokeRect(margin,margin,usable,height)
 c.beginPath();c.rect(margin,margin,usable,height);c.clip()
 c.save();c.translate(X(0),Y(2048));c.scale(k,k);sheet(c,map.overview);c.restore()
 c.lineWidth=2;c.strokeStyle='#cfae7077';c.strokeRect(X(0),Y(2048),k*2048,k*2048)
 if(w.insights?.streets?.length){
  c.strokeStyle='#7ed6bc';c.lineWidth=4;c.lineCap='round'
  c.beginPath()
  for(const r of map.roads)if(w.insights.streets.includes(r.way)){
   c.moveTo(X(r.a.x),Y(r.a.y));c.lineTo(X(r.b.x),Y(r.b.y))
  }
  c.stroke()
 }
 // The route joins surveyed street approaches, not a straight line through a building.
 if(dirs?.path){
  c.beginPath()
  for(const v of dirs.path.points)c.lineTo(X(v.x),Y(v.y))
  c.strokeStyle='#132827';c.lineWidth=6;c.lineJoin='round';c.stroke()
  c.strokeStyle=dirs.mode==='car'?'#ffcd82':'#89f5dc';c.lineWidth=3;c.stroke()
 }else if(!dirs&&goal!==1){
  const paths=map.routes.filter(path=>path.length&&w.sites[goal]?.outside&&
   (distance(path[0],w.sites[goal].outside!)<1||distance(path.at(-1)!,w.sites[goal].outside!)<1))
  const nearest=(path:XY[])=>Math.min(...path.map(q=>distance(q,p)))
  const best=paths.sort((a,b)=>nearest(a)-nearest(b))[0]
  if(best){
   c.beginPath()
   for(const v of best)c.lineTo(X(v.x),Y(v.y))
   c.setLineDash([6,6]);c.strokeStyle='#ffc674';c.lineWidth=2.5;c.stroke();c.setLineDash([])
  }
 }
 for(const q of map.overview.missing??[]){
  c.textAlign='center';c.font='bold '+font+'px Arial'
  c.fillStyle='#ffae87';c.fillText('?',X(q.x),Y(q.y))
 }
 const placed=Object.values(w.players).filter(q=>q.online).map(q=>({x:X(q.x),y:Y(q.y)}))
 w.sites.forEach((s,i)=>{
  let x=X(s.x),y=Y(s.y)
  const colour=goal===i?'#ffbf6a':'#d5e0d1'
  if(x<margin-30||x>margin+usable+30||y<margin-30||y>margin+height+30)return
  const fromX=x,fromY=y
  while(placed.some(q=>Math.hypot(x-q.x,y-q.y)<font*1.65))y-=font*1.8
  placed.push({x,y})
  c.beginPath();c.moveTo(fromX,fromY);c.lineTo(x,y);c.strokeStyle=colour;c.lineWidth=1.4;c.stroke()
  c.fillStyle='#142326';c.beginPath();c.arc(x,y,font*.76,0,7);c.fill();c.stroke()
  c.fillStyle=colour;c.font='bold '+font+'px monospace';c.textAlign='center';c.fillText(String(i+1),x,y+font*.33)
 })
 for(const [id,q] of Object.entries(w.players))if(q.online){
  c.beginPath();c.arc(X(q.x),Y(q.y),id===player?6:5,0,Math.PI*2)
  c.fillStyle=id===player?'#ffb34e':'#55e4d1';c.strokeStyle='#142326';c.lineWidth=2;c.fill();c.stroke()
 }
 c.restore();c.save()
 // Map paper frame, north arrow and real local-scale ruler. The sidebar
 // is a native, focusable DOM instrument instead of fixed canvas text.
 c.fillStyle='#e4c78f';c.textAlign='left';c.font='600 13px monospace'
 c.fillText('СЕВЕР ↑',margin+10,margin+19)
 const ruler=Math.min(120,usable*.25),metres=Math.round(ruler/k)
 c.fillStyle='#17291fe8';c.fillRect(margin+4,H-margin-53,ruler+30,46)
 c.fillStyle='#ddc89c';c.fillRect(margin+12,H-margin-19,ruler,2)
 c.fillRect(margin+12,H-margin-23,2,10);c.fillRect(margin+12+ruler,H-margin-23,2,10)
 c.fillText(metres+' м',margin+12,H-margin-29)
 c.fillText('Колесо: ×'+mapView.zoom.toFixed(1),margin,H-margin-2)
 c.restore()
}
