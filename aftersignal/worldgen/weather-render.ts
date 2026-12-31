/** Native world-space precipitation for the existing Canvas renderer.
 * Stable low-density landing points, no particle entities, no per-frame
 * wall queries. A covered landing cell is rejected, and an interior camera
 * does not display precipitation over the room or its furniture. */
import type {Scene} from '../worldgen/scene.ts'
import {around,stream,type XY} from '../worldgen/spatial.ts'
import {inShape,distance2} from '../worldgen/shape.ts'
import type {WeatherSample} from '../survival/weather.ts'
export const precipitationBudget=112
type Drop={x:number,y:number,phase:number,rank:number,sway:number}
const spacing=3.5,ring=6
/** Pure, deterministic bounded candidates; shared cells never reseed when
 * camera direction or frame count changes. */
export function weatherDrops(seed:string,centre:XY,covered:(p:XY)=>boolean){
 const cx=Math.floor(centre.x/spacing),cy=Math.floor(centre.y/spacing)
 const drops:Drop[]=[]
 for(let x=cx-ring;x<=cx+ring;x++)for(let y=cy-ring;y<=cy+ring;y++){
  if((x+y)%3===0)continue
  const rand=stream(seed,'weather-drop-v1',x+','+y)
  const rank=rand()
  // Keep the density believable even at full intensity.
  if(rank>.92)continue
  const p={x:(x+.18+.64*rand())*spacing,y:(y+.18+.64*rand())*spacing}
  if(covered(p))continue
  drops.push({...p,rank:rank/.92,phase:rand(),sway:rand()-.5})
 }
 // Prefer stable world ranks, not relative camera distance: entering a new
 // cell changes only distant candidates, never the positions of shared ones.
 return drops.sort((a,b)=>a.rank-b.rank).slice(0,precipitationBudget)
}
export function underRoofDrop(scene:Scene,p:XY){
 return scene.index.some(around(p,.45),plan=>plan.level===0&&
  (inShape(p,plan.shape)||plan.walls.some(e=>distance2(p,e.a,e.b)<.45**2)))
}
type Project=(x:number,y:number,h?:number)=>number[]
export function makePrecipitation(){
 let previous:WeakRef<object>|undefined,key='',drops:Drop[]=[],rebuilds=0
 function paint(c:CanvasRenderingContext2D,scene:object,seed:string,centre:XY,covered:(p:XY)=>boolean,
  inside:boolean,weather:WeatherSample,t:number,xy:Project,k:number,liveCovered?:(p:XY)=>boolean):number{
  if(inside||weather.precip<.045)return 0
  const cell=seed+'/'+Math.floor(centre.x/spacing)+'/'+Math.floor(centre.y/spacing)
  if(previous?.deref()!==scene||key!==cell){previous=new WeakRef(scene);key=cell;drops=weatherDrops(seed,centre,covered);rebuilds++}
  const {width:W,height:H}=c.canvas,amount=weather.precip
  let rendered=0
  c.save()
  const snow=weather.snow
  c.beginPath()
  // One particle path for all visible drops/flakes. Camera-independent
  // world anchoring and vector wind; purely presentation, no state writes.
  const one=(d:Drop,shift=0,dx=0,dy=0)=>{
   if(liveCovered?.({x:d.x+dx,y:d.y+dy}))return
   const phase=(d.phase+shift+t*(snow?.012:.073))%1,h=(1-phase)*(snow?2.65:3.1)
   const wind=(1-phase)*(snow?1.15:.75)
   const x=d.x+dx-weather.windX*wind+(snow?Math.sin(phase*Math.PI*2+d.phase*6)*.16:0),y=d.y+dy-weather.windY*wind
   const [u,v]=xy(x,y,h)
   if(u<-18||u>W+18||v<-18||v>H+18)return
   rendered++
   if(snow){
    const r=Math.max(1.05,Math.min(2.2,k*.075))*(.8+d.rank*.35)
    c.moveTo(u+r,v);c.arc(u,v,r,0,Math.PI*2)
   }else{
    const tail=Math.min(3.9,h+.52+amount*.42+d.rank*.27),[a,b]=xy(x-weather.windX*.16,y-weather.windY*.16,tail)
    c.moveTo(a,b);c.lineTo(u,v)
   }
  }
  for(const d of drops){
   if(d.rank>amount||rendered>=precipitationBudget)break
   one(d)
  }
  // Strong showers add a second, phase-shifted streak within the already
  // checked cell. No new geometry query, fixed global render budget.
  const second=Math.max(0,(amount-.67)/.33)
  for(const d of drops){
   if(d.rank>second||rendered>=precipitationBudget)break
   one(d,.47,.14,.12)
  }
  if(snow){c.fillStyle='rgba(220,233,231,'+(.4+amount*.38)+')';c.fill()}
  else{
   c.strokeStyle='rgba(163,205,207,'+(.25+amount*.45)+')';c.lineWidth=Math.max(.85,Math.min(1.5,k*.068));c.stroke()
   // World-anchored, fleeting ground ripples instead of a screen tint.
   if(amount>=.35){
    c.beginPath()
    for(const d of drops){
     if(d.rank>amount)break
     const phase=(d.phase+t*.073)%1
     if(phase<.92||liveCovered?.(d))continue
     const [u,v]=xy(d.x,d.y,.025),r=Math.max(1.5,k*(.055+(phase-.92)*.8))
     if(u<0||u>W||v<0||v>H)continue
     c.moveTo(u+r,v);c.ellipse(u,v,r,r*.49,0,0,Math.PI*2)
    }
    c.strokeStyle='rgba(172,211,206,'+(.15+amount*.25)+')';c.lineWidth=.85;c.stroke()
   }
  }
  c.restore();return rendered
 }
 return {paint,rebuilds:()=>rebuilds}
}
