/** Local rain puddles are presentation only. The saved weather seed/time is
 * the entire history: a bounded deterministic lookback, no new world state,
 * and no dependence on client frame count or wall clock. */
import {weatherAt,smooth} from '../survival/weather.ts'
import type {GeographicClimate} from '../survival/geographic-climate.ts'
import {around,clamp,stream,type XY} from './spatial.ts'
import {distance2,edges,inShape} from './shape.ts'
import {onMap,waterAt,type Scene} from './scene.ts'

const sampleStep=250,samples=18,minute=50
export const puddleHistory=samples*sampleStep
export function puddleWetness(tick:number,region:string,seed?:string,profile?:GeographicClimate,start?:number){
 if(!seed||!Number.isFinite(tick))return 0
 const t=Math.floor(Math.max(0,tick)/minute)*minute
 const now=weatherAt(t,region,seed,profile,start)
 if(now.snow||now.tempC<=0)return 0
 // More recent rain contributes more. All positive history expires after
 // 90 game minutes; a shower's end does not remove puddles in one frame.
 let sum=0
 for(let n=0;n<samples;n++){
  const at=t-n*sampleStep;if(at<0)break
  const sky=n?weatherAt(at,region,seed,profile,start):now
  if(!sky.snow&&sky.tempC>0)sum+=sky.rain*(samples-n)
 }
 return clamp(sum/(samples*(samples+1)/2)*1.45,0,1)
}
export function puddleSampler(){
 let last=-1,regionKey='',seedKey:string|undefined,version:number|undefined,lat:number|undefined,terrain:string|undefined,calendar:number|undefined,value=0
 return (tick:number,region:string,seed?:string,profile?:GeographicClimate,start?:number)=>{
  const t=Math.floor(Math.max(0,tick)/minute)*minute
  if(t!==last||region!==regionKey||seed!==seedKey||profile?.version!==version||profile?.latitude!==lat||profile?.terrain!==terrain||start!==calendar){
   last=t;regionKey=region;seedKey=seed;version=profile?.version;lat=profile?.latitude;terrain=profile?.terrain;calendar=start;value=puddleWetness(t,region,seed,profile,start)
  }
  return value
 }
}
// Use only existing effective paved material (including the import
// defaults); no new guesses for unknown, unpaved or iced surfaces.
const paved=new Set(['asphalt','paved','concrete','concrete:plates','concrete:lanes','paving_stones','sett','cobblestone','unhewn_cobblestone'])
/** The entire irregular patch is inside this disk. A native rounded road
 * capsule must contain it, and every water/roof boundary must miss it.
 * Conservatively exclude non-ground deck projections (even a bridge over
 * another road) instead of drawing a ground puddle over the deck. */
export function puddleGround(scene:Scene,p:XY,radius:number){
 const r=radius+.08,area=around(p,r)
 if(!onMap(scene,p,r)||waterAt(scene,p,r))return false
 if(scene.index.some(area,b=>b.level>=0&&(inShape(p,b.shape)||edges(b.shape).some(e=>distance2(p,e.a,e.b)<r*r))))return false
 let eligible=false
 for(const road of scene.roads.query(area)){
  const d=distance2(p,road.a,road.b),half=road.width/2
  if((road.level>0||road.bridge||road.tunnel)&&d<(half+r)**2)return false
  if(road.level===0&&!road.bridge&&!road.tunnel&&road.vehicle&&paved.has(road.surface)&&half>r&&d<(half-r)**2)eligible=true
 }
 return eligible
}
const grid=3,tile=12,ring=2,tileBudget=48,patchBudget=64
export type Puddle={key:string,centre:XY,radius:number,rank:number,points:readonly XY[],glint:readonly XY[]}
function cellPuddle(scene:Scene,seed:string,i:number,j:number):Puddle|undefined{
 const key=i+','+j,rand=stream(seed,'puddle-ground-v1',key)
 if(rand()>.48)return
 const centre={x:(i+.2+.6*rand())*grid,y:(j+.2+.6*rand())*grid},radius=.48+.51*rand(),rank=.07+.30*rand()
 if(!puddleGround(scene,centre,radius))return
 const yaw=rand()*Math.PI*2,ratio=.55+.35*rand(),cos=Math.cos(yaw),sin=Math.sin(yaw),points:XY[]=[]
 for(let k=0;k<10;k++){
  const angle=k*Math.PI/5,scale=.65+.35*rand(),x=Math.cos(angle)*radius*scale,y=Math.sin(angle)*radius*ratio*scale
  points.push({x:centre.x+x*cos-y*sin,y:centre.y+x*sin+y*cos})
 }
 const glint=points.slice(1,4).map(q=>({x:centre.x+(q.x-centre.x)*.69,y:centre.y+(q.y-centre.y)*.69}))
 return {key,centre,radius,rank,points,glint}
}
type Cache={seed:string,tiles:Map<string,Puddle[]>,view:string,patches:Puddle[],signature:string}
type Project=(x:number,y:number,h?:number)=>number[]
export function makePuddleArt(){
 const caches=new WeakMap<Scene,Cache>()
 function nearby(scene:Scene,seed:string,centre:XY){
  let cache=caches.get(scene)
  if(!cache||cache.seed!==seed){cache={seed,tiles:new Map(),view:'',patches:[],signature:''};caches.set(scene,cache)}
  const i=Math.floor(centre.x/tile),j=Math.floor(centre.y/tile),view=i+','+j
  if(view===cache.view)return cache
  const patches:Puddle[]=[]
  for(let x=i-ring;x<=i+ring;x++)for(let y=j-ring;y<=j+ring;y++){
   const key=x+','+y
   let row=cache.tiles.get(key)
   if(!row){
    row=[]
    for(let a=x*4;a<x*4+4;a++)for(let b=y*4;b<y*4+4;b++){const patch=cellPuddle(scene,seed,a,b);if(patch)row.push(patch)}
    if(cache.tiles.size>=tileBudget)cache.tiles.delete(cache.tiles.keys().next().value!)
    cache.tiles.set(key,row)
   }
   patches.push(...row)
  }
  // Stable rank across peers, movement and rotations. Never allocate a
  // district-wide texture; retain up to 48 small tiles and draw up to 64.
  patches.sort((a,b)=>a.rank-b.rank||(a.key<b.key?-1:a.key>b.key?1:0));if(patches.length>patchBudget)patches.length=patchBudget
  cache.view=view;cache.patches=patches;cache.signature=patches.map(p=>p.key).join(';');return cache
 }
 function paint(c:CanvasRenderingContext2D,scene:Scene,seed:string,centre:XY,amount:number,xy:Project,k:number){
  if(amount<=.07)return {amount,drawn:0,signature:'',tiles:0}
  const row=nearby(scene,seed,centre),{width,height}=c.canvas
  let drawn=0
  c.save()
  for(const p of row.patches){
   const alpha=smooth((amount-p.rank)/.32)*amount
   if(alpha<=.005)continue
   const [u,v]=xy(p.centre.x,p.centre.y),pad=p.radius*k*2+2
   if(u+pad<0||u-pad>width||v+pad<0||v-pad>height)continue
   const points=p.points.map(q=>xy(q.x,q.y,.003))
   c.beginPath()
   let last=points.at(-1)!
   for(let i=0;i<points.length;i++){
    const next=points[i],mid=[(last[0]+next[0])/2,(last[1]+next[1])/2]
    if(i===0)c.moveTo(mid[0],mid[1]);else c.quadraticCurveTo(last[0],last[1],mid[0],mid[1])
    last=next
   }
   const first=points[0];c.quadraticCurveTo(last[0],last[1],(last[0]+first[0])/2,(last[1]+first[1])/2);c.closePath()
   c.fillStyle=`rgba(32,56,62,${alpha*.62})`;c.fill()
   // Short, broken diffuse sky glint inside the water, no ring or outline.
   const glint=p.glint.map(q=>xy(q.x,q.y,.005));c.beginPath();c.moveTo(glint[0][0],glint[0][1]);c.quadraticCurveTo(glint[1][0],glint[1][1],glint[2][0],glint[2][1]);c.strokeStyle=`rgba(166,198,195,${alpha*.39})`;c.lineWidth=Math.max(.6,k*.035);c.lineCap='round';c.stroke()
   drawn++
  }
  c.restore();return {amount,drawn,signature:row.signature,tiles:row.tiles.size}
 }
 return {paint,nearby}
}
