import {cargoDentBand} from '../inventory/cargo-volume.ts'
import {roadHeadlightLook,roadHeadlightArtKey,type RoadHeadlightRead} from './road-headlights.ts'
import {roadRearGlassArtKey,type RoadRearGlassRead,type RoadRearGlassSlot} from './road-rear-glass.ts'
import {roadFrontGlassLook,roadFrontGlassArtKey,roadFrontGlassAlpha,type RoadFrontGlassRead} from './road-front-glass.ts'
import {openNativeSideDoors,nativeDoorExtent,type RoadFacet} from './vehicle-door-art.ts'
import {roadDoorArtKey} from './road-door-geometry.ts'
/** Rotline Q1.2 — original, component-based civilian utility van.
 * Coordinates are metres, local +X toward nose, +Z above ground.
 * Van extents match worldgen/scene.ts carFits(2.4,1.04).
 * No external geometry, brands or server state. */
import {paintSedanOccupants,paintVanOccupants,paintSeatedPerson,type VanOccupants,type OccupantArt} from './van-occupants-art.ts'
import {roadPrototype,roadServiceAccess,roadWheelAxles,roadCivilWindows,roadWindowPaneIndex,type RoadVehicleKind} from './road-prototypes.ts'
import {cameraTurn} from '../characters/rig.ts'
import {paintRestingPerson} from '../inventory/bedding-art.ts'
import {stretcherX,stretcherLength,stretcherWidth} from './road-vehicle-state.ts'
import {roadWindowLook,roadWindowArtKey,roadWindowSlot,roadWindowSlots,type RoadWindowsRead,type RoadWindowLook} from './road-windows.ts'
import {vanWindowLook,type VanWindowsRead} from './van-windows.ts'
import type {VanWheelLooks,WheelLook} from './van-wheels.ts'
import type {SteerLook} from './vehicle-steering-art.ts'
type V=[number,number,number]
type S=[number,number]
type Facet=RoadFacet&{rearOpening?:V[]}
type Surface=CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D
export type VehicleVisualState={bodyMudBand?:1|2,headlights?:RoadHeadlightRead,cargoBlocked?:number,powered:boolean,yaw?:number,cargoOpen?:boolean,hoodOpen?:boolean,frontBody?:number,windows?:VanWindowsRead,wheelLooks?:VanWheelLooks,steer?:SteerLook,occupants?:VanOccupants}
export const vanBounds={halfLength:2.4,halfWidth:1.04,height:2.08} as const
const ink='#263336',rubber='#242b2b',glass='#334f54'
const faceA='#8c9a8b',faceB='#697972',roof='#c6c6b3',trim='#4d5e59'
const tau=2*Math.PI
const facet=(pts:V[],normal:V,color:string,group=1,edge=ink,weight=.045,closed=true):Facet=>({pts,normal,color,group,edge,weight,closed})
const add=(list:Facet[],pts:V[],normal:V,color:string,group=1,edge=ink,weight=.045,closed=true)=>list.push(facet(pts,normal,color,group,edge,weight,closed))
const line=(list:Facet[],pts:V[],normal:V,color=ink,weight=.026,group=3)=>add(list,pts,normal,'',group,color,weight,false)
const atop:V=[0,0,1],front:V=[1,0,0],back:V=[-1,0,0]
const mudLook=(v:unknown):0|1|2=>v===1||v===2?v:0
const mudKey=(v:0|1|2)=>v?':mud'+v:''
const burnKey=(v:boolean|undefined)=>v===true?':burned':''
// Native existing body facets only: dark heat-stained steel and restrained
// oxidized edges. No geometry, active fire or component-state substitution.
const scorched=(base:string,metal:string,burned:boolean)=>burned?mudTint(base,metal,.88):base
const mudTint=(base:string,soil:string,blend:number)=>'#'+[1,3,5].map(i=>Math.round(parseInt(base.slice(i,i+2),16)*(1-blend)+parseInt(soil.slice(i,i+2),16)*blend).toString(16).padStart(2,'0')).join('')
/** Restrained native wet-ground splashes on the actual lower outer steel
 * between the wheel arches. Authored local coordinates, no new silhouette,
 * tyres, glass, lamps or physical condition. Existing door partition owns
 * any moving leaf. Only two finite cached cosmetic variants. */
function muddyMetal(M:Facet[],side:number,width:number,x0:number,x1:number,z0:number,z1:number,base:string,mud:0|1|2){
 if(!mud||x1-x0<.25||z1-z0<.06)return
 const n:V=[0,side,0],q=([u,v]:number[]):V=>[x0+(x1-x0)*u,width*side,z0+(z1-z0)*v]
 const patch=(points:number[][],soil='#594633',blend=.76,group=3)=>add(M,points.map(q),n,mudTint(base,soil,blend),group,'',0)
 // Different broken smears, not a row of circles or full repaint.
 patch([[.02,.08],[.16,.11],[.20,.31],[.29,.19],[.34,.27],[.43,.07],[.33,.03]])
 patch([[.64,.08],[.72,.24],[.79,.16],[.88,.35],[.97,.23],[.98,.06],[.79,.03]])
 patch([[.14,.36],[.24,.47],[.29,.41],[.20,.28]],'#806548',.72)
 if(mud===2){
  patch([[.02,.24],[.11,.45],[.18,.39],[.26,.68],[.34,.48],[.44,.55],[.53,.22],[.67,.43],[.76,.33],[.87,.71],[.97,.46],[.96,.07],[.08,.04]],'#594633',.80)
  patch([[.07,.19],[.25,.27],[.33,.16],[.49,.21],[.64,.09],[.79,.20],[.95,.11],[.85,.04],[.18,.03]],'#45362b',.76,4)
  patch([[.13,.53],[.20,.79],[.30,.72],[.23,.51]],'#806548',.73,4)
  patch([[.71,.48],[.80,.65],[.84,.85],[.91,.74],[.85,.56]],'#806548',.73,4)
 }
}
/** Native crumpled rear sill/rail: bounded two damage bands, on the true
 * back-facing metal only, including when a real cargo lid is raised.
 * Healthy cached geometry and lamps/glazing remain exactly unchanged. */
function rearCargoDent(M:Facet[],x:number,width:number,low:number,high:number,band:1|2){
 const w=width*(band===1?.43:.76),z=(high+low)/2,h=high-low,a=(y:number,k:number):V=>[x,y,z+h*k]
 const fold=[a(-w,.18),a(-w*.54,-.27),a(-w*.10,.11),a(w*.29,-.29),a(w,.12)]
 add(M,[...fold,a(w*.55,.40),a(-w*.58,.40)],back,'#3c4d48',4,'#293a36',.020)
 line(M,fold,back,'#abac96',.022,5)
 if(band===2)line(M,[a(-w*.76,-.38),a(-w*.20,-.44),a(w*.18,-.34),a(w*.78,-.42)],back,'#77857b',.025,5)
}
const f3=(x:number,y:number,z:number):V=>[x,y,z]
const normalWheels:VanWheelLooks=[0,0,0,0]
/** Local +X is the nose, +Y the driver's left (same vanSeatDoorOffset).
 * Select before camera/yaw projection; rotating camera cannot swap tyres. */
export function wheelLookAt(looks:VanWheelLooks,localX:number,localY:number):WheelLook{
 return looks[(localX>0?0:2)+(localY>0?0:1)]??0
}
const steerBand=(v:unknown):SteerLook=>v===-1?-1:v===1?1:0
/** Rotate only the already-authored front tyre/rim facets. Art remains
 * inside the existing body/clearance envelope; neutral never changes a
 * vertex, normal, model key or raster. No wheel physics is introduced. */
function steerFront(facets:Facet[],first:number,axle:number,centreY:number,look:SteerLook,halfWidth:number){
 if(!look)return
 const limit=halfWidth+.085
 let angle=look*.35,cs=1,sn=0
 const wheel=facets.slice(first)
 const rotated=([x,y,z]:V):V=>[axle+(x-axle)*cs-(y-centreY)*sn,centreY+(x-axle)*sn+(y-centreY)*cs,z]
 // Clamp actual rendered tire overhang without distorting its circular
 // geometry. This is a finite three-band visual, not an Ackermann model.
 for(let step=0;step<12;step++){
  cs=Math.cos(angle);sn=Math.sin(angle)
  if(wheel.every(f=>f.pts.every(p=>Math.abs(rotated(p)[1])<=limit)))break
  angle*=.83
 }
 for(let i=first;i<facets.length;i++){
  const f=facets[i],[x,y,z]=f.normal
  facets[i]={...f,pts:f.pts.map(rotated),normal:[x*cs-y*sn,x*sn+y*cs,z]}
 }
}

/** Actual wheel removed state, native small hub/bare disc and the physical
 * mounted scissor jack under that real axle. Normal 0/1/2 paths untouched. */
function strippedWheel(M:Facet[],a:number,side:number,y:number,r:number,look:WheelLook){
 const n:V=[0,side,0],P=(p:V[],normal:V,col:string,edge=ink,weight=.027)=>add(M,p,normal,col,0,edge,weight),at=(x:number,z:number,depth=y*.94):V=>[a+x,side*depth,z],disc=(radius:number,depth:number)=>Array.from({length:12},(_,i)=>at(Math.cos(i*tau/12)*radius,r+Math.sin(i*tau/12)*radius,depth))
 const rr=look===4?r*.60:r*.24;P(disc(rr,y*.86),n,'#2d3837');P(disc(rr*.88,y*.94),n,'#828b7b','#293735',.035);P(disc(r*.20,y*.95),n,'#485750','#a0a18a',.023);P(disc(r*.085,y*.956),n,'#b4b29a')
 for(let k=0;k<5;k++){const t=k*tau/5,x=Math.cos(t)*rr*.63,z=r+Math.sin(t)*rr*.63;P([at(x-.022,z-.022),at(x+.022,z-.022),at(x+.022,z+.022),at(x-.022,z+.022)],n,'#d0cab0',ink,.012)}
 mountedJack(M,a,side,y,r)
}
function mountedJack(M:Facet[],a:number,side:number,y:number,r:number,full=false){
 const n:V=[0,side,0],P=(p:V[],normal:V,col:string,edge=ink,weight=.027)=>add(M,p,normal,col,0,edge,weight)
 // In the removed state retain the exact approved small jack. While the
 // tyre is mounted, the support sits further along the actual sill, outside
 // the tyre's silhouette and never follows steering.
 const j=a+(a>0?-1:1)*(full?r+.18:.23),jy=side*y*(full?.94:.78),h=r*.80,foot=.16,point=(x:number,z:number):V=>[j+x,jy,z]
 P([[j-foot,jy-side*.08,.025],[j+foot,jy-side*.08,.025],[j+foot,jy+side*.08,.025],[j-foot,jy+side*.08,.025]],[0,0,1],'#9c7d54',ink,.025)
 line(M,[point(-.125,.05),point(.11,h),point(-.11,h),point(.125,.05)],n,'#766a54',.055,0);line(M,[point(-.15,.06),point(.15,.06)],n,'#b1a080',.036,0);line(M,[point(-.105,h),point(.105,h)],n,'#a9a38d',.045,0)
}

function model(powered:boolean,cargoOpen=false,damage=0,panes:[number,number]=[0,0],wheels:VanWheelLooks=normalWheels,steer:SteerLook=0,hoodOpen=false,headlights?:RoadHeadlightRead,cargoDent:0|1|2=0,mud:0|1|2=0):Facet[]{
 const M:Facet[]=[],P=(p:V[],n:V,col:string,g=1,e=ink,w=.045)=>add(M,p,n,col,g,e,w)
 // Closed chassis with separate rubber tyres and bumper/valance. Front/rear
 // taper inside the same authoritative collision rectangle.
 for(const side of [-1,1]){
  const n:V=[0,side,0],py=(xz:number[][],width:number):V[]=>xz.map(([x,z])=>[x,width*side,z] as V)
  const p=(xz:number[][],width:number,col:string,g=1,e=ink,w=.04)=>P(py(xz,width),n,col,g,e,w)
  const l=(xz:number[][],width:number,col=ink,w=.023,g=3)=>line(M,py(xz,width),n,col,w,g)
  for(const a of [-1.47,1.43]){
   const wheelStart=M.length
   const rings=[.79,.925,1.03],radius=.425,raw=wheelLookAt(wheels,a,side),look=(raw>=5?raw-5:raw) as WheelLook
   if(raw===3||raw===4){strippedWheel(M,a,side,1.03,.447,raw);continue}
   const tire=(r:number,y:number,offset=0):V[]=>Array.from({length:16},(_,i)=>[a+r*Math.cos(i*tau/16+offset),y*side,.447+r*Math.sin(i*tau/16+offset)] as V)
   // Keep the original rim and hub centred. Only the rubber contour and
   // local sidewall details change. A zero-condition tyre is still mounted,
   // so draw deflated/torn rubber rather than a magically missing wheel.
   const rubberRing=(r:number,y:number):V[]=>look===0?tire(r,y):Array.from({length:16},(_,i)=>{
    const t=i*tau/16,sn=Math.sin(t),cs=Math.cos(t)
    const shape=look===2?(sn>0?.83:.90)*(i%3===0?.92:1):.97
    const x=a+r*shape*cs*(sn<-.25?1.06:1)
    const z=Math.max(look===2?.10:.065,.447+r*shape*sn)
    return [x,y*side,z] as V
   })
   const inner=rubberRing(radius*.95,rings[0]),thread=rubberRing(radius,rings[1]),outer=rubberRing(radius*.95,rings[2])
   for(let i=0;i<16;i++){
    const j=(i+1)%16,theta=(i+.5)*tau/16,n2:V=[Math.cos(theta),side*.16,Math.sin(theta)]
    P([inner[i],inner[j],thread[j],thread[i]],n2,i%2?'#384040':'#343c3e',0,rubber,.015)
    P([thread[i],thread[j],outer[j],outer[i]],n2,i%2?'#2d3634':'#313938',0,rubber,.016)
   }
   P(outer,n,look===2?'#383c37':look===1?'#303b39':rubber,0,ink,.035)
   if(look){
    // Worn groove/scuff stays outside the steel rim; on a ruined tyre the
    // folded lower sidewall and torn edge make the physical condition readable.
    const y=1.032*side
    line(M,[[a-.33,y,.35],[a-.28,y,.23],[a-.13,y,.14],[a+.05,y,.12]],n,'#716b50',.028,0)
    line(M,[[a+.24,y,.71],[a+.31,y,.60],[a+.34,y,.47]],n,'#657268',.025,0)
    if(look===2){
     P([[a-.36,y,.20],[a-.27,y,.08],[a-.08,y,.055],[a+.22,y,.07],[a+.36,y,.15],[a+.28,y,.22],[a+.09,y,.13],[a-.10,y,.20]],n,'#28332f',0,'#53605a',.035)
     line(M,[[a-.31,y,.20],[a-.18,y,.16],[a-.10,y,.24],[a+.03,y,.19],[a+.18,y,.24]],n,'#847861',.028,0)
    }
   }
   P(tire(radius*.60,rings[2]+.004),n,look===2?'#887967':look===1?'#737971':'#666f6d',0,'#1d292b',.05)
   P(tire(radius*.37,rings[2]+.005),n,'#354346',0,'#77817a',.023)
   P(tire(radius*.12,rings[2]+.006),n,'#8e9282',0,ink,.019)
   for(let i=0;i<6;i++){const t=i*tau/6;line(M,[[a+.125*Math.cos(t),side*1.037,.447+.125*Math.sin(t)],[a+.217*Math.cos(t),side*1.037,.447+.217*Math.sin(t)]],n,'#99a49a',.036,0)}
   if(a>0)steerFront(M,wheelStart,a,side*.91,steer,vanBounds.halfWidth);if(raw>=5)mountedJack(M,a,side,1.03,.447,true)
  }
  // Body cut-outs around both tyres: actual arch rather than a square on top.
  const skirt=[[-2.35,.51],[-2.07,.35],[-1.95,.35],[-1.92,.58],[-1.82,.77],[-1.65,.88],[-1.45,.91],[-1.23,.86],[-1.07,.73],[-.99,.53],[-.98,.33],[.92,.33],[.93,.55],[1.04,.76],[1.21,.88],[1.44,.91],[1.65,.86],[1.83,.71],[1.89,.52],[1.9,.35],[2.25,.42],[2.36,.63],[2.34,1.05],[1.83,1.15],[-2.34,1.15]]
  p(skirt,1.002,faceA,1)
  p([[-2.35,.55],[-2.08,.42],[-1.96,.42],[-1.95,.59],[-2.08,.68],[-2.35,.72]],1.008,trim,2,ink,.024)
  p([[-.95,.35],[.90,.35],[.89,.53],[-.94,.53]],1.008,trim,2,ink,.026)
  p([[1.92,.39],[2.24,.44],[2.34,.66],[1.92,.64]],1.008,trim,2,ink,.024)
  const upper=[[-2.34,1.15],[-2.29,1.88],[-2.11,2], [.69,2],[1.06,1.91],[1.61,1.26],[1.83,1.15]]
  p(upper,.998,faceA)
  // Recesses in cargo doors, separate cabin windows, darker inside frames.
  p([[-2.16,1.25],[-2.13,1.79],[-1.93,1.87],[-.39,1.87],[-.33,1.25]],1.001,faceB,2,ink,.028)
  p([[-2.08,1.31],[-2.03,1.78],[-1.92,1.81],[-.45,1.81],[-.39,1.32]],1.005,'#87958a',3,'#a4aa98',.023)
  // Fixed crew-seat quarter glass inset into the original sliding door.
  // Operable left/right cabin panes remain separate physical components.
  p([[-1.34,1.30],[-1.37,1.80],[-.42,1.84],[-.37,1.30]],1.009,glass,3,ink,.035)
  p([[-1.30,1.34],[-1.32,1.76],[-.45,1.79],[-.41,1.34]],1.012,'#4d6c70',4,'#607b77',.018)
  p([[-1.28,1.72],[-1.24,1.76],[-.51,1.78],[-.55,1.68]],1.014,'#829590',5,'',0)
  const pane=panes[side===1?0:1]
  p([[.04,1.27],[.02,1.90],[.66,1.91],[.91,1.80],[1.39,1.25]],1.004,pane>=2?'#263632':glass,2,ink,.045)
  if(pane<2){
   p([[.09,1.32],[.09,1.85],[.57,1.86],[.8,1.76],[1.24,1.32]],1.006,'#4e6d70',3,'#466164',.018)
   p([[.12,1.80],[.22,1.85],[.72,1.82],[.80,1.75],[.79,1.48]],1.008,'#79918c',4,'',0)
   p([[.60,1.33],[.92,1.33],[.85,1.46],[.67,1.48]],1.009,'#273b3e',4,'',0)
   l([[.47,1.84],[.47,1.33]],1.010,'#2c4246',.022)
   if(pane===1){l([[.62,1.5],[.50,1.68],[.65,1.86]],1.013,'#b2c4b8',.018,4);l([[.62,1.50],[.88,1.51],[1.16,1.34]],1.013,'#b2c4b8',.018,4);l([[.62,1.50],[.55,1.33]],1.013,'#b2c4b8',.017,4)}
  }else{
   p([[.10,1.32],[.12,1.64],[.42,1.65],[.48,1.32]],1.006,'#47584c',3,'#293832',.023)
   p([[.12,1.68],[.15,1.79],[.35,1.80],[.37,1.68]],1.007,'#617263',3,'#34443b',.019)
   if(pane===3){
    p([[.09,1.33],[.09,1.68],[.17,1.52],[.23,1.57],[.28,1.40],[.38,1.48],[.47,1.33]],1.013,'#6e9290',4,'#b0c3b9',.018)
    p([[.72,1.33],[.79,1.49],[.85,1.41],[.91,1.44],[1.12,1.33]],1.013,'#527573',4,'#9fb7af',.018)
   }
  }
  l([[-.14,1.94],[-.14,.55]],1.013,'#465b57',.033)
  l([[1.61,1.26],[1.67,.88]],1.013,'#536260',.033)
  l([[-.30,1.91],[-.24,.57],[-2.10,.57],[-2.15,1.09]],1.013,'#4b5c55',.028)
  l([[-2.15,1.10],[-.31,1.10]],1.013,'#a3ada0',.02)
  l([[-.20,1.10],[1.71,1.10]],1.013,'#b1b8a4',.025)
  p([[-.10,1.03],[.22,1.03],[.23,1.11],[-.10,1.11]],1.019,'#45514e',3,ink,.018)
  p([[-.69,1.04],[-.38,1.04],[-.36,1.1],[-.67,1.1]],1.019,'#475854',3,ink,.016)
  // Belt trim and dirt on lower panels, deliberately muted in a storm-lit world.
  p([[-.95,.61],[.92,.61],[.90,.72],[-.96,.70]],1.01,'#68796e',2,'',0)
  muddyMetal(M,side,1.012,-.93,.89,.41,.73,faceA,mud)
  p([[-2.32,1.0],[-2.16,1.04],[-2.16,.83],[-2.30,.78]],1.014,'#744941',4,'#463c39',.022)
  p([[2.04,.85],[2.19,.85],[2.19,.92],[2.04,.92]],1.014,'#c89e61',3,'#4d524a',.02)
  // Door mirrors stay within physical width; the darker underside provides depth.
  p([[1.08,1.42],[1.28,1.39],[1.27,1.51],[1.08,1.52]],1.037,'#263b3b',4,ink,.022)
  l([[1.09,1.43],[.99,1.38]],1.035,'#263b3b',.035)
  if(damage){
   p([[1.81,1.02],[2.22,.97],[2.32,.79],[2.16,.86],[1.98,.80]],1.018,'#65776d',3,'#4f625a',.025)
   l([[1.84,.95],[2.00,.91],[2.13,.82],[2.27,.86]],1.020,'#c4c1a7',.028,4)
   if(damage===2){p([[1.89,.70],[2.22,.81],[2.34,.65],[2.16,.56],[1.98,.64]],1.021,'#4c5b55',4,'#394b46',.032);l([[1.94,.69],[2.13,.63],[2.29,.67]],1.023,'#b0b9a4',.021,4)}
  }
  // Wheel arch highlights, placed above the rubber face.
  for(const a of [-1.47,1.43]){ const edge=Array.from({length:10},(_,i)=>f3(a+.48*Math.cos(Math.PI*i/9),side*1.013,.44+.48*Math.sin(Math.PI*i/9)));line(M,edge,n,'#bdc1ac',.042,3)}
 }
 // True front sheet-metal stamping and two separate rear doors.
 const cp=(x:number,yz:number[][],n:V,col:string,g=1,e=ink,w=.039)=>P(yz.map(([y,z])=>[x,y,z]),n,col,g,e,w)
 const cl=(x:number,yz:number[][],n:V,col=ink,w=.023)=>line(M,yz.map(([y,z])=>[x,y,z]),n,col,w)
 cp(2.35,[[-1,.63],[-.91,.51],[.91,.51],[1,.63],[.94,1.04],[.80,1.13],[-.80,1.13],[-.94,1.04]],front,faceA)
 cp(2.385,[[-.85,.45],[.85,.45],[.98,.60],[.88,.70],[-.88,.70],[-.98,.60]],front,trim,2,ink,.048)
 cp(2.391,[[-.53,.80],[.53,.80],[.54,1.025],[-.54,1.025]],front,'#354644',2,ink,.032)
 for(let i=0;i<3;i++)cl(2.395,[[-.49,.846+i*.062],[.49,.846+i*.062]],front,'#7c8e87',.025)
 cp(2.399,[[-.22,.665],[.22,.665],[.22,.743],[-.22,.743]],front,'#b3b0a1',3,ink,.023)
 cl(2.4,[[-.14,.704],[.14,.704]],front,'#696c62',.023)
 for(const side of [-1,1]){
  const lamp=[.60,.91].map(y=>y*side).sort((a,b)=>a-b)
  const look=roadHeadlightLook(headlights,side===1?'left':'right',powered),lit=look===2||look===3
  cp(2.391,[[lamp[0],.79],[lamp[1],.79],[lamp[1],1.008],[lamp[0],1.021]],front,look===4?'#34413d':look===3?'#d9c58b':lit?'#f8e6ab':'#b0b4a1',3,'#414943',.032)
  cl(2.397,[[lamp[0]+.035,.85],[lamp[1]-.035,.85]],front,look===4?'#6c7770':lit?'#fff5cd':'#7b8b83',.035)
  if(look!==4)cl(2.399,[[lamp[0]+.027,.968],[lamp[1]-.027,.963]],front,lit?'#fff5da':'#ced0b9',.026)
  if(look===1||look===3||look===4){const x=lamp[0];cl(2.402,[[x+.06,1.008],[x+.16,.90],[x+.25,.98]],front,'#424e47',.018);cl(2.403,[[x+.16,.90],[x+.12,.81]],front,look===4?'#858d82':'#d7d4be',.017)}
  if(look===4)cp(2.404,[[lamp[0]+.14,.86],[lamp[0]+.19,.88],[lamp[0]+.21,.95],[lamp[0]+.15,.94]],front,'#252e2c',4,'#59645c',.015)
 }
 cp(-2.345,[[-.99,.53],[.99,.53],[.99,1.87],[.85,1.98],[-.85,1.98],[-.99,1.87]],back,faceB)
 for(const side of [-1,1]){
  const u=(n:number)=>n*side
  if(!cargoOpen){
   cp(-2.356,[[u(.035),.74],[u(.84),.74],[u(.84),1.83],[u(.035),1.9]],back,'#8a9789',2,ink,.032)
   cp(-2.364,[[u(.21),1.21],[u(.71),1.21],[u(.71),1.69],[u(.21),1.69]],back,glass,3,ink,.035)
   cp(-2.366,[[u(.28),1.64],[u(.65),1.64],[u(.65),1.46],[u(.39),1.46]],back,'#57787a',4,'',0)
  }else{
   // Dark cargo aperture stays within the existing rear frame. Parked split
   // doors pivot outward around their own vertical outer hinges.
   const d=side*.84,c=.21,si=Math.sqrt(1-c*c),normal:V=[-c,side*si,0],inward:V=[c,-side*si,0]
   const flap=(yz:number[][],n:V,color:string,g=3)=>P(yz.map(([y,z])=>[-2.356-(.84-y)*si,d+(y-.84)*side*c,z]),n,color,g,ink,.031)
   flap([[.035,.74],[.84,.74],[.84,1.83],[.035,1.9]],normal,'#8a9789')
   flap([[.035,.74],[.84,.74],[.84,1.83],[.035,1.9]],inward,'#687b70')
   flap([[.21,1.21],[.71,1.21],[.71,1.69],[.21,1.69]],normal,glass,4)
   flap([[.21,1.21],[.71,1.21],[.71,1.69],[.21,1.69]],inward,'#3d5250',4)
   flap([[.10,.96],[.31,.96],[.31,1.03],[.10,1.03]],normal,trim,4)
   flap([[.10,.96],[.31,.96],[.31,1.03],[.10,1.03]],inward,'#a3ad9a',4)
  }
  cp(-2.371,[[u(.86),.80],[u(.97),.80],[u(.97),1.11],[u(.86),1.11]],back,'#8d4a3e',3,ink,.026)
  cp(-2.374,[[u(.86),.96],[u(.97),.96],[u(.97),1.09],[u(.86),1.09]],back,'#ba7455',4,'',0)
  if(!cargoOpen)cl(-2.38,[[u(.10),1.04],[u(.22),1.04]],back,'#354642',.046)
 }
 cp(-2.389,[[-.99,.47],[-.87,.39],[.87,.39],[.99,.47],[.95,.60],[-.95,.60]],back,trim,2,ink,.046)
 if(cargoDent)rearCargoDent(M,-2.404,.87,.41,.58,cargoDent)
 cp(-2.398,[[-.22,.79],[.22,.79],[.22,.87],[-.22,.87]],back,'#b8b69f',3,ink,.024)
 cl(-2.4,[[-.125,.82],[.14,.82]],back,'#676b61',.025)
 if(!cargoOpen)cl(-2.4,[[0,.70],[0,1.94]],back,'#4c625a',.028)
 else {
  cp(-2.352,[[-.83,.76],[.83,.76],[.83,1.83],[-.83,1.83]],back,'#293932',2,ink,.032)
  cp(-2.354,[[-.77,.77],[.77,.77],[.57,.91],[-.57,.91]],back,'#6b796b',2,ink,.022)
  for(const y of [-.52,-.26,0,.26,.52])cl(-2.355,[[y,.78],[y*.8,.90]],back,'#9ba591',.016)
  cp(-2.353,[[-.68,1.13],[-.61,1.13],[-.61,1.69],[-.68,1.69]],back,'#53685b',2,ink,.018)
 }
 // Sloped bonnet, flat roof and gently bevelled roof-line.
 P([[-2.15,-.83,2.079],[.73,-.83,2.079],[.98,-.70,1.95],[.98,.70,1.95],[.73,.83,2.079],[-2.15,.83,2.079]],atop,roof,1)
 for(const side of [-1,1]){
  const n:V=[0,.6*side,1]
  P([[-2.29,.998*side,1.88],[.69,.998*side,2],[1.06,.998*side,1.91],[.98,.70*side,1.95],[.73,.83*side,2.079],[-2.15,.83*side,2.079]],n,'#b8bdab',1,ink,.039)
  line(M,[[-2.14,.70*side,2.08],[.64,.70*side,2.08]],atop,'#a8b09f',.034)
  line(M,[[-1.96,.45*side,2.08],[.51,.45*side,2.08]],atop,'#b1b8a8',.027)
 }
 P([[-2.345,-.86,1.98],[-2.345,.86,1.98],[-2.15,.83,2.079],[-2.15,-.83,2.079]],[-.38,0,1],'#a2af9e',1)
 P([[.98,-.70,1.95],[1.06,-.998,1.91],[1.70,-.93,1.22],[1.70,.93,1.22],[1.06,.998,1.91],[.98,.70,1.95]],[1,0,1],'#8ba299',1,ink,.045)
 P([[1.12,-.84,1.852],[1.12,.84,1.852],[1.63,.83,1.315],[1.63,-.83,1.315]],[1,0,1],glass,2,ink,.049)
 P([[1.16,-.77,1.82],[1.16,.77,1.82],[1.58,.27,1.375],[1.58,-.63,1.375]],[1,0,1],'#517375',3,'#425f60',.023)
 P([[1.18,-.67,1.802],[1.18,.69,1.802],[1.24,.61,1.74],[1.24,-.58,1.74]],[1,0,1],'#7a9391',4,'',0)
 P([[1.56,-.68,1.38],[1.60,-.68,1.345],[1.60,.69,1.345],[1.56,.69,1.38]],[1,0,1],'#253b3c',4,'',0)
 for(const y of [-.40,.40])line(M,[[1.61,y+.21,1.34],[1.45,y-.12,1.51]],[1,0,1],'#293b3c',.030,4)
 if(!hoodOpen){
 P([[1.70,-.93,1.22],[2.12,-.86,1.12],[2.32,-.78,1.07],[2.32,.78,1.07],[2.12,.86,1.12],[1.70,.93,1.22]],[.16,0,1],'#bbc0ad',1)
 P([[1.77,-.73,1.21],[2.12,-.68,1.14],[2.16,.68,1.13],[1.77,.73,1.21]],[.16,0,1],'#b4bba9',2,'#85958b',.028)
 if(damage){
  const n:V=[.16,0,1]
  P([[1.94,-.58,1.19],[2.12,-.46,1.15],[2.25,-.13,1.13],[2.05,-.24,1.16]],n,'#87968a',3,'#677c70',.025)
  line(M,[[1.92,-.59,1.195],[2.04,-.33,1.175],[2.20,-.17,1.14]],n,'#c4c5ae',.023,4)
  cp(2.397,[[-.40,.71],[-.12,.79],[.25,.73],[.12,.65]],front,'#68756a',3,'#465953',.027)
  if(damage===2){
   P([[1.83,.13,1.21],[2.13,.05,1.16],[2.29,.49,1.10],[2.12,.67,1.15]],n,'#677c71',3,'#52685e',.030)
   line(M,[[1.83,.15,1.215],[2.05,.32,1.18],[2.28,.49,1.11]],n,'#c9c6ab',.029,4)
   cp(2.399,[[-.43,.59],[.47,.65],[.42,.54],[-.28,.50]],front,'#4a5b53',4,'#313f3c',.032)
  }
 }
 }else{
  // Retain original cowl and nose frame. The actual compact installed
  // engine, radiator, battery, oil filter and coolant bottle are visible
  // below the hinged native bonnet; no fictional removed parts. All
  // coordinates remain inside the original physical bounds and roof height.
  const bay=[ [1.73,-.84,1.14],[2.28,-.73,1.035],[2.28,.73,1.035],[1.73,.84,1.14] ] as V[]
  P(bay,[.16,0,1],'#263731',1,ink,.035)
  for(const sign of [-1,1]){
   P([[1.70,.93*sign,1.22],[2.12,.86*sign,1.12],[2.32,.78*sign,1.07],[2.28,.73*sign,1.035],[1.73,.84*sign,1.14]], [.16,0,1], '#8f9b8c',2,ink,.026)
  }
  const block=(x1:number,x2:number,y1:number,y2:number,z1:number,z2:number,col:string,side:string,top:string)=>{
   P([[x1,y1,z2],[x2,y1,z2],[x2,y2,z2],[x1,y2,z2]],atop,top,2,ink,.018)
   P([[x2,y1,z1],[x2,y2,z1],[x2,y2,z2],[x2,y1,z2]],front,col,2,ink,.016)
   P([[x1,y2,z1],[x2,y2,z1],[x2,y2,z2],[x1,y2,z2]],[0,1,0],side,2,ink,.016)
   P([[x1,y1,z1],[x2,y1,z1],[x2,y1,z2],[x1,y1,z2]],[0,-1,0],side,2,ink,.016)
  }
  // Finned radiator across the front and compact central engine head.
  block(2.18,2.26,-.64,.64,1.00,1.095,'#52625b','#344642','#778780')
  for(let j=0;j<7;j++)line(M,[[2.182,-.54+j*.18,1.098],[2.255,-.54+j*.18,1.098]],atop,'#a1a99a',.017,3)
  block(1.81,2.105,-.235,.255,1.025,1.185,'#576862','#42524d','#89978d')
  for(let j=0;j<4;j++)line(M,[[1.83,-.17+j*.12,1.188],[2.09,-.17+j*.12,1.188]],atop,'#aeb4a3',.023,3)
  // Battery, two terminals, reservoir, oil filler/filter and routed hoses.
  block(1.83,2.055,-.67,-.34,1.025,1.145,'#3b4540','#303d39','#666e64')
  P([[1.85,-.63,1.151],[1.905,-.63,1.151],[1.905,-.565,1.151],[1.85,-.565,1.151]],atop,'#af6752',3,ink,.014)
  P([[1.98,-.40,1.151],[2.035,-.40,1.151],[2.035,-.345,1.151],[1.98,-.345,1.151]],atop,'#b3b69e',3,ink,.014)
  block(1.81,2.03,.38,.65,1.03,1.135,'#a7ad93','#7d8c7d','#c1c5a5')
  block(1.88,1.96,.45,.53,1.135,1.161,'#46594e','#293a34','#687a6c')
  block(2.055,2.135,.27,.39,1.035,1.13,'#595448','#3d493e','#818c76')
  line(M,[[1.94,.26,1.19],[2.065,.31,1.155],[2.13,.37,1.13],[2.19,.37,1.105]],atop,'#253633',.037,3)
  line(M,[[1.86,-.59,1.155],[1.76,-.38,1.15],[1.82,-.24,1.18]],atop,'#995a48',.027,3)
  const hingeX=1.70,hingeZ=1.22,angle=-1.48,cs=Math.cos(angle),sn=Math.sin(angle)
  const fold=([x,y,z]:V):V=>[hingeX+(x-hingeX)*cs+(z-hingeZ)*sn,y,hingeZ-(x-hingeX)*sn+(z-hingeZ)*cs]
  const orig:V[]=[[1.70,-.93,1.22],[2.12,-.86,1.12],[2.32,-.78,1.07],[2.32,.78,1.07],[2.12,.86,1.12],[1.70,.93,1.22]],top=orig.map(fold),bottom=orig.map(([x,y,z])=>fold([x,y,z-.045]))
  const n:V=[.16*cs+sn,0,-.16*sn+cs],under:V=[-n[0],0,-n[2]]
  P(top,n,'#bbc0ad',4,ink,.041);P(bottom,under,'#869387',4,ink,.044)
  for(const side of [-1,1])line(M,([[1.77,.67*side,1.20],[2.25,.64*side,1.085]] as V[]).map(fold),n,'#a1ad9b',.025,5)
  for(const y of [-.40,.40])line(M,([[1.76,y,1.176],[2.23,y*.9,1.045]] as V[]).map(fold),under,'#b3bfae',.030,5)
  for(const side of [-1,1]){
   for(const [k,j] of side===1?[[3,4],[4,5]]:[[0,1],[1,2]])P([top[k],top[j],bottom[j],bottom[k]],[0,side,0],'#829386',4,ink,.022)
   const fixed:V=[2.19,.70*side,1.085],raised=fold([2.15,.70*side,1.075]);line(M,[fixed,raised],[0,side,.35],'#a2ac94',.034,4)
  }
  P([top[2],top[3],bottom[3],bottom[2]],[cs,0,-sn],'#829386',4,ink,.022)
  if(damage){cp(2.397,[[-.40,.71],[-.12,.79],[.25,.73],[.12,.65]],front,'#68756a',3,'#465953',.027);if(damage===2)cp(2.399,[[-.43,.59],[.47,.65],[.42,.54],[-.28,.50]],front,'#4a5b53',4,'#313f3c',.032)}
 }
 return M
}
const models=[model(false),model(true),model(false,true),model(true,true)]
const damagedModels=new Map<string,Facet[]>()
const width=336,openWidth=384,height=304,oy=200,density=40
const sprites=new Map<string,HTMLCanvasElement|OffscreenCanvas>()
// Same approved component model, including its original eight canonical
// directions; intermediate angles are rasterised lazily, never ghost-blended.
const viewCount=32,cacheMax=32
const turnIndex=(yaw:number,cam:number)=>((Math.round(yaw*viewCount/tau+cam*viewCount/4)%viewCount)+viewCount)%viewCount
function renderView(g:Surface,facets:Facet[],view:number){
 const a=view*tau/viewCount,s=Math.sin(a),c=Math.cos(a)
 const vx=c-s,vy=-(s+c)
 const screen=(p:V):S=>[(c+s)*p[0]+(c-s)*p[1],(vx*p[0]+vy*p[1])*.5-p[2]]
 const depth=(p:V)=>p[0]*vx+p[1]*vy+p[2]
 const faces=facets.flatMap(f=>{
  const [nx,ny,nz]=f.normal
  return nx*vx+ny*vy+nz>.015&&(!f.rearOpening||vx<-.27&&-vx>=Math.abs(vy)*.55)?[{f,d:f.pts.reduce((a,p)=>a+depth(p),0)/f.pts.length}]:[]
 }).sort((a,b)=>(a.f.group+(a.f.doorLeaf?(a.f.doorLeaf*vy>0?6:-6):0))-(b.f.group+(b.f.doorLeaf?(b.f.doorLeaf*vy>0?6:-6):0))||a.d-b.d)
 g.lineJoin='round';g.lineCap='round'
 for(const {f} of faces){
  if(f.rearOpening){g.save();g.beginPath();for(const [i,p] of f.rearOpening.entries()){const [x,y]=screen(p);if(i)g.lineTo(x,y);else g.moveTo(x,y)}g.closePath();g.clip()}
  g.beginPath()
  for(let i=0;i<f.pts.length;i++){
   const [x,y]=screen(f.pts[i]);if(i===0)g.moveTo(x,y);else g.lineTo(x,y)
  }
  if(f.closed){g.closePath();g.fillStyle=f.color;g.fill()}
  if(f.weight>0&&f.edge){g.strokeStyle=f.edge;g.lineWidth=f.weight;g.stroke()}
  if(f.rearOpening)g.restore()
 }
}
function sprite(view:number,powered:boolean,cargoOpen:boolean,damage:number,panes:[number,number],wheels:VanWheelLooks,steer:SteerLook,hoodOpen=false,headlights?:RoadHeadlightRead,cargoDent:0|1|2=0,mud:0|1|2=0){
 const left=roadHeadlightLook(headlights,'left',powered),right=roadHeadlightLook(headlights,'right',powered)
 if(left===right&&(left===0||left===2)){powered=left===2;headlights=undefined}
 const lampKey=roadHeadlightArtKey(headlights),wheelKey=wheels.join(''),steerKey=(steer?':steer'+steer:'')+(hoodOpen?':hood':'')+lampKey+(cargoDent?':cargoDent'+cargoDent:'')+mudKey(mud)
 const key=view+':'+Number(powered)+':'+Number(cargoOpen)+':'+damage+':'+panes.join('')+':'+wheelKey+steerKey,stored=sprites.get(key)
 if(stored){sprites.delete(key);sprites.set(key,stored);return stored}
 const w=cargoOpen?openWidth:width
 const b=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,height):Object.assign(document.createElement('canvas'),{width:w,height})
 const g=b.getContext('2d') as Surface|null
 if(!g)return
 g.translate(w/2,oy);g.scale(density,density)
 const index=(cargoOpen?2:0)+Number(powered),variant=index+':'+damage+':'+panes.join('')+':'+wheelKey+steerKey
 let geometry=damage||panes[0]||panes[1]||wheelKey!=='0000'||steer||hoodOpen||headlights||cargoDent||mud?damagedModels.get(variant):models[index]
 if(!geometry){geometry=model(powered,cargoOpen,damage,panes,wheels,steer,hoodOpen,headlights,cargoDent,mud);if(damagedModels.size>=16)damagedModels.delete(damagedModels.keys().next().value!);damagedModels.set(variant,geometry)}
 renderView(g,geometry,view)
 if(sprites.size>=cacheMax)sprites.delete(sprites.keys().next().value!)
 sprites.set(key,b)
 return b
}
/** Yaw comes from confirmed vehicle state and shortest-arc presentation
 * interpolation; legacy/initial vans without yaw retain the approved +X. */
export function paintVehicle(c:CanvasRenderingContext2D,x:number,y:number,zoom:number,camera:number,visual:VehicleVisualState){
 const view=turnIndex(visual.yaw??0,camera)
 const condition=visual.frontBody??100,damage=condition<80?2:condition<95?1:0
 const wheels=visual.wheelLooks?.length===4&&visual.wheelLooks.every(n=>Number.isInteger(n)&&n>=0&&n<=7)?visual.wheelLooks:normalWheels
 const b=sprite(view,visual.powered,!!visual.cargoOpen,damage,[vanWindowLook(visual.windows?.left),vanWindowLook(visual.windows?.right)],wheels,steerBand(visual.steer),!!visual.hoodOpen,visual.headlights,cargoDentBand(visual.cargoBlocked),mudLook(visual.bodyMudBand))
 if(!b)return
 const off=zoom/density,a=view*tau/viewCount,s=Math.sin(a),v=Math.cos(a)
 const ground=(x:number,y:number):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((v-s)*x-(v+s)*y)*.5]
 c.save();c.translate(x,y)
 c.fillStyle='#19272570';c.beginPath()
 for(const [i,p] of ([[-2.38,-1.03],[2.38,-1.03],[2.38,1.03],[-2.38,1.03]] as S[]).entries()){
  const [x,y]=ground(p[0],p[1]);if(i)c.lineTo(x,y);else c.moveTo(x,y)
 }
 c.closePath();c.fill()
 c.drawImage(b,-b.width/2*off,-oy*off,b.width*off,height*off)
 if(visual.occupants)paintVanOccupants(c,zoom,a,visual.yaw??0,camera,visual.occupants,visual.windows,!!visual.cargoOpen,steerBand(visual.steer))
 c.restore()
}


/** Render the actual mounted tyre's coarse condition only. The original
 * healthy tyre paths remain unchanged; worn sidewall and torn flattened
 * rubber retain the original rim and physical footprint. */
function roadTyreWear(M:Facet[],axle:number,side:number,y:number,r:number,look:WheelLook){
 if(!look)return
 const n:V=[0,side,0],at=(x:number,z:number):V=>[axle+x*r,side*y,z*r]
 line(M,[at(-.88,.89),at(-.72,.47),at(-.41,.22),at(-.12,.15)],n,'#827960',.036,0)
 line(M,[at(.77,1.55),at(.91,1.19),at(.94,.94)],n,'#6d7565',.030,0)
 if(look===2){
  add(M,[at(-.87,.35),at(-.70,.10),at(-.31,.04),at(.36,.06),at(.84,.24),at(.56,.37),at(.25,.22),at(-.19,.25),at(-.59,.42)],n,'#28332f',0,'#677164',.036)
  line(M,[at(-.67,.33),at(-.43,.19),at(-.16,.27),at(.12,.13),at(.44,.25)],n,'#8e8266',.054,0)
 }
}
/** The existing three independently installed road electrical components
 * become visible at their actual service opening. No extra repairable part
 * is invented. Hinge and proportions are native to this specific body. */
function roadBonnet(M:Facet[],hinge:number,tip:number,w:number,endW:number,z:number,endZ:number,body:string,shade:string,radiatorFault=false,oilFilterFault=false){
 const P=(p:V[],n:V,col:string,g=1,e=ink,t=.031)=>add(M,p,n,col,g,e,t),len=tip-hinge,at=(u:number,y:number,d=0):V=>[hinge+len*u,y,z+(endZ-z)*u+d]
 const edge:V[]=[at(0,-w),at(1,-endW),at(1,endW),at(0,w)]
 P(edge.map(([x,y,a])=>[x,y,a-.045]),atop,'#263532',2,ink,.039)
 const part=(u:number,v:number,ya:number,yb:number,color:string,side:string,top:string)=>{
  const a=at(u,ya,-.016),b=at(v,yb,-.016),aa=at(u,ya,.070),bb=at(v,yb,.070)
  P([a,[b[0],ya,b[2]],[bb[0],ya,bb[2]],aa],[0,-1,0],side,3)
  P([[a[0],yb,a[2]],b,bb,[aa[0],yb,aa[2]]],[0,1,0],side,3)
  P([[b[0],ya,b[2]],b,bb,[bb[0],ya,bb[2]]],front,color,3)
  P([aa,[bb[0],ya,bb[2]],bb,[aa[0],yb,aa[2]]],atop,top,3,ink,.022)
 }
 // Distinct mounted battery terminals, starter casing and drive belt.
 part(.24,.76,-endW*.76,-endW*.30,'#4e5850','#35443d','#728071')
 for(const [u,y,col] of [[.36,-endW*.63,'#b17f65'],[.64,-endW*.41,'#b5bca3']] as [number,number,string][])P([at(u-.04,y-.045,.074),at(u+.04,y-.045,.074),at(u+.04,y+.045,.074),at(u-.04,y+.045,.074)],atop,col,4,ink,.014)
 part(.26,.73,-endW*.13,endW*.28,'#69766e','#44564f','#8e998a')
 for(const u of [.38,.60])line(M,[at(u,-endW*.10,.075),at(u,endW*.24,.075)],atop,'#394d45',.025,4)
 part(.34,.80,endW*.41,endW*.73,'#4d5650','#35433e','#727e70')
 line(M,[at(.40,endW*.48,.076),at(.70,endW*.48,.076),at(.70,endW*.66,.076),at(.40,endW*.66,.076),at(.40,endW*.48,.076)],atop,'#202d2b',.046,4)
 // A real mounted radiator now occupies the front edge of the service bay.
 // Only actual radiator condition selects the bent/darkened core detail.
 part(.84,.96,-endW*.82,endW*.82,'#626d64','#3c504b',radiatorFault?'#655b4b':'#9aab9e')
 for(let i=0;i<7;i++){const y=(-.70+i*.23)*endW;line(M,[at(.85,y,.076),at(.95,y,.076)],atop,radiatorFault&&i>=2&&i<=4?'#5d4942':'#344644',.025,4)}
 if(radiatorFault)line(M,[at(.85,-endW*.31,.078),at(.92,-endW*.18,.078),at(.86,endW*.07,.078)],atop,'#b49376',.031,4)
 // Actual installed compact spin-on oil filter in the remaining service bay
 // beside the engine. A native faceted cylinder, not a fictional engine swap.
 const fu=.16,fy=endW*.53,fr=Math.min(.09,endW*.15),ur=Math.min(.125,fr/Math.max(.15,len)),ring=(h:number)=>Array.from({length:8},(_,j)=>at(fu+ur*Math.cos(j*tau/8),fy+fr*Math.sin(j*tau/8),h)),cap=ring(.101),base=ring(-.013)
 for(let j=0;j<8;j++){const k=(j+1)%8,n:V=[Math.cos((j+.5)*tau/8),Math.sin((j+.5)*tau/8),0];P([base[j],base[k],cap[k],cap[j]],n,oilFilterFault?'#67584b':'#6d7861',3,ink,.017)}
 P(cap,atop,oilFilterFault?'#74604b':'#a7ad85',4,ink,.018)
 const bolt=ring(.103).map(([x,y,z])=>[at(fu,fy,.103)[0]+(x-at(fu,fy,.103)[0])*.34,fy+(y-fy)*.34,z] as V);P(bolt,atop,'#36433b',5,ink,.010)
 if(oilFilterFault)line(M,[at(fu-ur*.60,fy-fr*.35,.105),at(fu+ur*.40,fy+fr*.42,.105)],atop,'#332c25',.030,5)

 const a=-1.48,c=Math.cos(a),r=Math.sin(a),slope=(z-endZ)/Math.max(.05,len)
 const fold=([x,y,h]:V):V=>[hinge+(x-hinge)*c+(h-z)*r,y,z-(x-hinge)*r+(h-z)*c]
 const raised=edge.map(fold),under=edge.map(([x,y,h])=>fold([x,y,h-.034])),n:V=[slope*c+r,0,-slope*r+c],un:V=[-n[0],0,-n[2]]
 P(raised,n,body,5,ink,.041);P(under,un,shade,5,ink,.041)
 for(const [i,j,sy] of [[0,1,-1],[2,3,1]])P([raised[i],raised[j],under[j],under[i]],[0,sy,0],shade,5,ink,.025)
 P([raised[1],raised[2],under[2],under[1]],[c,0,-r],shade,5,ink,.023)
 for(const sign of [-1,1]){
  line(M,[at(.82,sign*endW*.82,-.035),fold(at(.76,sign*endW*.82,-.036))],[0,sign,.2],'#a0aa95',.033,5)
  line(M,[fold(at(.11,sign*endW*.47,-.038)),fold(at(.87,sign*endW*.42,-.038))],un,'#b2baad',.029,6)
 }
}
/** True cab-over driver-side access. Fold the small service hatch upwards,
 * rather than pretending that a front bonnet or whole tilting cab exists.
 * The aperture and folded panel remain within the native cab clearance. */
function roadCabHatch(M:Facet[],doorX:number,w:number,z:number,body:string,shade:string){
 const P=(p:V[],n:V,col:string,g=1,e=ink,t=.028)=>add(M,p,n,col,g,e,t),x0=doorX-.86,x1=doorX-.36,y=w*.965+.018,z0=z-.46,z1=z-.12,n:V=[0,1,0]
 const face=(a:number,b:number,l:number,h:number,dy=0):V[]=>[[a,y+dy,l],[b,y+dy,l],[b,y+dy,h],[a,y+dy,h]]
 P(face(x0,x1,z0,z1),n,'#263532',4,ink,.037)
 P(face(x0+.045,x0+.25,z0+.05,z1-.07,.006),n,'#788678',5,ink,.022)
 P(face(x0+.075,x0+.117,z1-.10,z1-.064,.011),n,'#b17f65',6,ink,.013);P(face(x0+.174,x0+.217,z1-.10,z1-.064,.011),n,'#b5bca3',6,ink,.013)
 P(face(x0+.28,x1-.045,z0+.055,z0+.17,.006),n,'#889388',5,ink,.020)
 line(M,[[x0+.294,y+.011,z1-.065],[x1-.065,y+.011,z1-.065],[x1-.065,y+.011,z0+.195],[x0+.294,y+.011,z0+.195],[x0+.294,y+.011,z1-.065]],n,'#343f3b',.036,6)
 const h=z1-z0,tipY=y+h*Math.sin(.24),tipZ=z1+h*Math.cos(.24),lid:V[]=[[x0,y,z1],[x1,y,z1],[x1,tipY,tipZ],[x0,tipY,tipZ]]
 P(lid,[0,1,-.245],shade,6,ink,.037);line(M,[lid[2],lid[3]],[0,1,-.245],body,.039,7)
 line(M,[[x0+.035,y+.018,z1+.035],[x1-.035,y+.018,z1+.035]],n,'#a8b09d',.034,7)
}
/** Overlay actual condition on the native side pane polygon. Open/broken
 * cavities stay dark inside the frame; fragments/cracks are contained in it. */
function roadPaneDetail(M:Facet[],poly:V[],normal:V,look:RoadWindowLook){
 if(!look)return
 const center=poly.reduce((a,b)=>a.map((x,i)=>x+b[i]/poly.length) as V,[0,0,0] as V),lift=(p:V):V=>p.map((x,i)=>x+normal[i]*.010) as V,mix=(a:V,b:V,t:number):V=>a.map((x,i)=>x+(b[i]-x)*t) as V,at=(a:V,b:V,t:number)=>lift(mix(a,b,t))
 if(look===1){const c=lift(mix(center,poly[0],.17));for(const j of [1,2,poly.length-1]){const e=poly[j],mid=at(center,e,.53);line(M,[c,mid,at(center,e,.86)],normal,'#b2c4b8',.020,5)}return}
 const lower=[...poly].sort((a,b)=>a[2]-b[2]).slice(0,2).sort((a,b)=>a[0]-b[0]),l=lower[0],r=lower[1]
 add(M,[at(l,center,.14),at(l,center,.52),at(r,center,.55),at(r,center,.12)],normal,'#40564b',3,'#293a32',.018)
 line(M,[at(l,r,.10),at(l,r,.90)],normal,'#5d7261',.027,4)
 if(look===3){
  const shards=(a:number,b:number,t:number)=>[at(l,r,a),lift(mix(mix(l,r,a+(b-a)*.30),center,t)),at(l,r,a+(b-a)*.53),lift(mix(mix(l,r,a+(b-a)*.76),center,t*.62)),at(l,r,b)]
  add(M,shards(.03,.43,.43),normal,'#6e9290',4,'#b0c3b9',.018)
  add(M,shards(.66,.97,.34),normal,'#527573',4,'#9fb7af',.018)
 }
}
/** Original three-box civilian sedan. The short bonnet, stepped boot,
 * low roof, distinct glass slopes and round wheels are a different native
 * physical model, not the van with a colour filter. All extents in metres. */
function sedanModel(powered:boolean,damage:number,cargoOpen=false,steer:SteerLook=0,serviceOpen=false,wheels:VanWheelLooks=normalWheels,radiatorFault=false,oilFilterFault=false,windows?:RoadWindowsRead,openDoors?:readonly number[],frontGlassState?:RoadFrontGlassRead,rearGlassState?:RoadRearGlassRead,headlightState?:RoadHeadlightRead,cargoDent:0|1|2=0,mud:0|1|2=0,burned=false):Facet[]{
 const M:Facet[]=[],P=(p:V[],n:V,col:string,g=1,e=ink,w=.038)=>add(M,p,n,col,g,e,w)
 const body=scorched('#987562','#413832',burned),upper=scorched('#b29a82','#57483e',burned),shade=scorched('#755d50','#342e2a',burned),belt=scorched('#554c45','#292825',burned),metal='#8b8b7b',win='#456367'
 for(const side of [-1,1]){
  const n:V=[0,side,0],py=(xz:number[][],width:number):V[]=>xz.map(([x,z])=>[x,width*side,z] as V)
  const p=(xz:number[][],width:number,col:string,g=1,e=ink,w=.038)=>P(py(xz,width),n,col,g,e,w)
  const l=(xz:number[][],width:number,col=ink,w=.023,g=3)=>line(M,py(xz,width),n,col,w,g)
  for(const a of roadWheelAxles('sedan')){
   const wheelStart=M.length,raw=wheelLookAt(wheels,a,side),look=(raw>=5?raw-5:raw) as WheelLook
   if(raw===3||raw===4){strippedWheel(M,a,side,.916,.36,raw);continue}
   const ring=(r:number,y:number):V[]=>Array.from({length:16},(_,i)=>[a+r*Math.cos(i*tau/16),side*y,look===2&&r>.30?Math.max(.070,.36+r*Math.sin(i*tau/16)):.36+r*Math.sin(i*tau/16)] as V)
   const inner=ring(.334,.76),outer=ring(.34,.916)
   for(let i=0;i<16;i++){const j=(i+1)%16,t=(i+.5)*tau/16;P([inner[i],inner[j],outer[j],outer[i]],[Math.cos(t),side*.16,Math.sin(t)],i%2?'#353b38':'#303733',0,rubber,.015)}
   P(outer,n,look===2?'#383c37':look===1?'#303b39':rubber,0,ink,.035);roadTyreWear(M,a,side,.917,.36,look);P(ring(.215,.92),n,metal,0,'#2c3634',.038);P(ring(.145,.921),n,'#4e5854',0,'#acac95',.025);P(ring(.061,.922),n,'#9b9d8e',0,ink,.023)
   for(let i=0;i<5;i++){const t=i*tau/5;line(M,[[a+.092*Math.cos(t),side*.923,.36+.092*Math.sin(t)],[a+.156*Math.cos(t),side*.923,.36+.156*Math.sin(t)]],n,'#c1beaa',.025,0)}
   if(a>0)steerFront(M,wheelStart,a,side*.84,steer,roadPrototype('sedan').bounds.halfWidth);if(raw>=5)mountedJack(M,a,side,.916,.36,true)
  }
  const sideStart=M.length
  // Wheel arch cuts expose tyre silhouettes; the low rocker and door stamp
  // have the same outline vocabulary used by the utility van.
  const arch=(x:number)=>Array.from({length:9},(_,i)=>[x+.40*Math.cos(Math.PI-i*Math.PI/8),.36+.40*Math.sin(Math.PI-i*Math.PI/8)])
  const skirt=[[-2.15,.42],[-1.78,.32],...arch(-1.34),[-.94,.27],[.95,.27],...arch(1.35),[1.79,.32],[2.12,.42],[2.16,.63],[2.06,.83],[-2.08,.87],[-2.15,.69]]
  p(skirt,.888,body);p([[-.92,.30],[.92,.30],[.92,.42],[-.92,.42]],.894,shade,2,ink,.027)
  p([[-2.09,.75],[2.05,.75],[2.02,.82],[-2.08,.86]],.895,belt,3,'',0)
  // B-pillars, separate side windows, bright lip and horizontal door seams.
  const cabin=(xz:number[][],col:string,g=1,e=ink,w=.038)=>P(xz.map(([x,z])=>[x,side*(.884-(z-.86)*.245),z] as V),[0,side,.245],col,g,e,w)
  cabin([[-1.39,.86],[-.92,1.38],[-.70,1.46],[.55,1.46],[.82,1.37],[1.30,.86]],upper)
  const rearLook=roadWindowLook(windows,roadWindowSlot(1,side)),rearPoly=[[-1.23,.90],[-.82,1.35],[-.68,1.39],[-.16,1.39],[-.14,.90]]
  cabin(rearPoly,rearLook>=2?'#263632':win,2)
  const paneLook=roadWindowLook(windows,roadWindowSlot(0,side)),frontPoly=[[-.07,.90],[-.10,1.39],[.53,1.39],[.72,1.33],[1.15,.90]]
  cabin(frontPoly,paneLook>=2?'#263632':win,2)
  if(rearLook<2)cabin([[-1.12,.94],[-.77,1.32],[-.65,1.35],[-.21,1.35],[-.20,.94]],'#597779',3,'',0)
  if(paneLook<2)cabin([[.00,.94],[-.02,1.35],[.50,1.35],[.65,1.29],[1.00,.94]],'#597779',3,'',0)
  if(paneLook<2)cabin([[.10,1.30],[.42,1.31],[.59,1.25],[.69,1.15],[.44,1.21]],'#8da4a0',4,'',0)
  if(rearLook<2)cabin([[-.99,1.08],[-.77,1.31],[-.66,1.33],[-.35,1.33],[-.59,1.23]],'#78918c',4,'',0)
  if(rearLook)roadPaneDetail(M,rearPoly.map(([x,z])=>[x,side*(.884-(z-.86)*.245),z] as V),[0,side,.245],rearLook)
  if(paneLook)roadPaneDetail(M,frontPoly.map(([x,z])=>[x,side*(.884-(z-.86)*.245),z] as V),[0,side,.245],paneLook)
  l([[-.12,.85],[-.12,.43],[-1.00,.43],[-1.09,.57]],.90,belt,.029)
  l([[1.18,.85],[.95,.43],[-.10,.43]],.90,belt,.029)
  p([[-.37,.68],[-.15,.68],[-.14,.73],[-.36,.73]],.905,metal,3,ink,.018)
  p([[.66,.68],[.87,.68],[.88,.73],[.67,.73]],.905,metal,3,ink,.018)
  l([[-2.04,.64],[-1.77,.63]],.91,'#b67c61',.033);l([[1.77,.68],[2.04,.65]],.91,'#d1ae77',.033)
  for(const a of roadWheelAxles('sedan'))l(arch(a),.90,scorched('#ba9c83','#77604e',burned),.035)
  p([[.91,1.05],[1.10,1.03],[1.11,1.13],[.94,1.14]],.92,'#354644',4,ink,.022)
  muddyMetal(M,side,.897,-.91,.90,.33,.62,body,mud)
  openNativeSideDoors(M,sideStart,'sedan',side,openDoors)
  if(damage){p([[1.67,.67],[1.98,.60],[2.11,.48],[1.90,.52],[1.73,.46]],.906,shade,3,ink,.021);l([[1.67,.69],[1.89,.59],[2.08,.53]],.91,'#c9ab91',.03);if(damage===2)l([[1.69,.55],[1.82,.47],[2.05,.47]],.911,'#d0b095',.032)}
 }
 const cp=(x:number,yz:number[][],n:V,col:string,g=1,e=ink,w=.036)=>P(yz.map(([y,z])=>[x,y,z]),n,col,g,e,w)
 const cl=(x:number,yz:number[][],n:V,col=ink,w=.023)=>line(M,yz.map(([y,z])=>[x,y,z]),n,col,w)
 cp(2.15,[[-.87,.43],[.87,.43],[.86,.75],[.69,.83],[-.69,.83],[-.86,.75]],front,body)
 cp(2.19,[[-.88,.40],[.88,.40],[.86,.51],[-.86,.51]],front,'#646b61',3,ink,.042)
 cp(2.193,[[-.44,.57],[.44,.57],[.43,.76],[-.43,.76]],front,'#344542',2,ink,.027)
 for(let i=0;i<3;i++)cl(2.197,[[-.40,.60+i*.061],[.40,.60+i*.061]],front,'#8e9b90',.024)
 for(const side of [-1,1]){const a=.49*side,b=.79*side,look=roadHeadlightLook(headlightState,side>0?'left':'right',powered);cp(2.196,[[a,.59],[b,.59],[b,.76],[a,.765]],front,look===4?'#34403d':look===2?'#f4df9b':look===3?'#b9aa72':'#b9bdab',3,'#4b5048',.028);cl(2.198,[[a,.70],[b,.695]],front,look===4?'#5e716b':look===2?'#fff2c6':look===3?'#d7c88e':'#8e9688',.024);if(look===1||look>=3)cl(2.20,[[a,.62],[(a+b)/2,.70],[b,.75]],front,look===4?'#8faaa0':'#766b58',.023)}
 cp(2.198,[[-.20,.445],[.20,.445],[.20,.51],[-.20,.51]],front,'#c0bb9d',4,ink,.021)
 cp(-2.15,[[-.87,.41],[.87,.41],[.86,.75],[.69,.855],[-.69,.855],[-.86,.75]],back,shade)
 cp(-2.19,[[-.87,.40],[.87,.40],[.86,.50],[-.86,.50]],back,'#646b61',3,ink,.042)
 if(cargoDent)rearCargoDent(M,-2.208,.84,.405,.495,cargoDent)
 for(const side of [-1,1])cp(-2.195,[[.47*side,.59],[.80*side,.59],[.80*side,.76],[.47*side,.76]],back,'#9a4f3e',3,ink,.027)
 cp(-2.197,[[-.21,.59],[.21,.59],[.21,.69],[-.21,.69]],back,'#b9b69f',3,ink,.023)
 if(!cargoOpen)P([[-2.08,-.78,.86],[-1.38,-.86,.88],[-1.38,.86,.88],[-2.08,.78,.86]],[-.04,0,1],upper)
 else{
  // Real boot aperture and hinged lid; original closed sedan facets stay exact.
  P([[-2.08,-.78,.86],[-1.38,-.86,.88],[-1.38,.86,.88],[-2.08,.78,.86]],atop,'#263532',2,ink,.037)
  const hinge=-1.38,tip=-1.70,z=1.54
  P([[hinge,-.86,.88],[tip,-.78,z],[tip,.78,z],[hinge,.86,.88]],[-1,0,1],upper,3,ink,.043)
  P([[hinge,-.76,.895],[tip,-.69,z-.035],[tip,.69,z-.035],[hinge,.76,.895]],[1,0,-1],'#695e50',3,ink,.030)
  for(const side of [-1,1])line(M,[[-2.00,side*.73,.86],[-1.65,side*.73,1.42]],[0,side,0],'#777b6e',.035,4)
 }
 if(!serviceOpen){
 P([[1.29,-.86,.87],[2.07,-.76,.83],[2.07,.76,.83],[1.29,.86,.87]],[.05,0,1],upper)
 line(M,[[1.39,-.66,.875],[1.99,-.61,.84],[1.99,.61,.84],[1.39,.66,.875]],[.05,0,1],'#7d6e5f',.027,3)
 }else roadBonnet(M,1.29,2.07,.86,.76,.87,.83,upper,shade,radiatorFault,oilFilterFault)
 P([[-.92,-.72,1.38],[-.70,-.73,1.46],[.55,-.73,1.46],[.82,-.72,1.37],[.82,.72,1.37],[.55,.73,1.46],[-.70,.73,1.46],[-.92,.72,1.38]],atop,scorched('#c2af93','#64544a',burned))
 P([[.82,-.72,1.37],[1.29,-.86,.87],[1.29,.86,.87],[.82,.72,1.37]],[1,0,1],upper)
 const windshield:V[]=[[.86,-.65,1.325],[1.23,-.76,.94],[1.23,.76,.94],[.86,.65,1.325]],windLook=roadFrontGlassLook(frontGlassState),windNormal:V=[1,0,1]
 P(windshield,windNormal,windLook>=3?'#263632':glass,2,ink,.037)
 if(windLook<3){P([[.90,-.59,1.29],[1.17,-.67,.98],[1.17,.67,.98],[.90,.59,1.29]],windNormal,'#638180',3,'',0)
 line(M,[[1.18,-.60,.98],[.99,-.21,1.20]],windNormal,'#324441',.028,4)
 line(M,[[1.18,.17,.98],[.98,.56,1.20]],windNormal,'#324441',.028,4)}
 if(windLook)roadPaneDetail(M,windshield,windNormal,windLook===4?2:windLook)
 P([[-.92,-.72,1.38],[-1.39,-.87,.88],[-1.39,.87,.88],[-.92,.72,1.38]],[-1,0,1],upper)
 const rearPane:V[]=[[-.97,-.65,1.332],[-1.31,-.76,.965],[-1.31,.76,.965],[-.97,.65,1.332]],rearLook=roadFrontGlassLook(rearGlassState?.center),rearNormal:V=[-1,0,1]
 P(rearPane,rearNormal,rearLook>=3?'#263632':win,2,ink,.036)
 if(rearLook<3)P([[-1.01,-.59,1.286],[-1.25,-.68,1.01],[-1.25,.68,1.01],[-1.01,.59,1.286]],rearNormal,'#607c7b',3,'',0)
 if(rearLook)roadPaneDetail(M,rearPane,rearNormal,rearLook===4?2:rearLook)
 if(damage&&!serviceOpen){P([[1.65,-.50,.864],[1.96,-.24,.845],[2.02,-.04,.846],[1.77,-.15,.867]],[.05,0,1],shade,3,'#6b6255',.022);line(M,[[1.63,-.50,.87],[1.84,-.30,.855],[2.01,-.06,.85]],[.05,0,1],'#d2ba9c',.025,4)}
 return M
}
const sedanSprites=new Map<string,{canvas:OffscreenCanvas|HTMLCanvasElement,anchor:number}>(),sedanModels=new Map<string,Facet[]>()
export function paintSedan(c:CanvasRenderingContext2D,x:number,y:number,zoom:number,camera:number,visual:{yaw:number,powered:boolean,condition:number,burned?:true,bodyMudBand?:1|2,cargoBlocked?:number,cargoOpen?:boolean,serviceOpen?:boolean,wheelLooks?:VanWheelLooks,radiatorFault?:boolean,oilFilterFault?:boolean,windows?:RoadWindowsRead,frontGlass?:RoadFrontGlassRead,rearGlass?:RoadRearGlassRead,headlights?:RoadHeadlightRead,openDoors?:readonly number[],steer?:SteerLook,occupants?:Partial<Record<number,OccupantArt>>}){
 const view=turnIndex(visual.yaw,camera),damage=visual.condition<45?2:visual.condition<75?1:0,mud=mudLook(visual.bodyMudBand),cargoDent=cargoDentBand(visual.cargoBlocked),steer=steerBand(visual.steer),wheels=visual.wheelLooks??normalWheels,wheelKey=wheels.some(Boolean)?':wheels'+wheels.join(''):'',modelKey=Number(visual.powered)+':'+damage+(visual.cargoOpen?':open':'')+(steer?':steer'+steer:'')+(visual.serviceOpen?':service':'')+wheelKey+(visual.serviceOpen&&visual.radiatorFault?':radiatorFault':'')+(visual.serviceOpen&&visual.oilFilterFault?':oilFilterFault':'')+roadWindowArtKey('sedan',visual.windows)+roadDoorArtKey(visual.openDoors)+roadFrontGlassArtKey(visual.frontGlass)+roadRearGlassArtKey('sedan',visual.rearGlass)+roadHeadlightArtKey(visual.headlights)+(cargoDent?':cargoDent'+cargoDent:'')+mudKey(mud)+burnKey(visual.burned),key=view+':'+modelKey
 let b=sedanSprites.get(key)
 if(b){sedanSprites.delete(key);sedanSprites.set(key,b)}
 else {
  let model=sedanModels.get(modelKey);if(!model){model=sedanModel(visual.powered,damage,visual.cargoOpen,steer,visual.serviceOpen,wheels,visual.radiatorFault,visual.oilFilterFault,visual.windows,visual.openDoors,visual.frontGlass,visual.rearGlass,visual.headlights,cargoDent,mud,visual.burned===true);if(sedanModels.size>=24)sedanModels.delete(sedanModels.keys().next().value!);sedanModels.set(modelKey,model)}
  const ext=visual.openDoors?.length?nativeDoorExtent(model,(width/density-.28)/2,roadPrototype('sedan').bounds.height):undefined,bw=ext?Math.ceil((ext.radius*2+.28)*density):width,anchor=ext?Math.ceil((ext.radius*.5+ext.visualH+.15)*density):oy,bh=ext?anchor+Math.ceil((ext.radius*.5+.15)*density):height
  const bitmap=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(bw,bh):Object.assign(document.createElement('canvas'),{width:bw,height:bh}),g=bitmap.getContext('2d') as Surface|null;if(!g)return
  g.translate(bw/2,anchor);g.scale(density,density);renderView(g,model,view)
  if(sedanSprites.size>=32)sedanSprites.delete(sedanSprites.keys().next().value!);b={canvas:bitmap,anchor};sedanSprites.set(key,b)
 }
 const off=zoom/density,a=view*tau/viewCount,s=Math.sin(a),v=Math.cos(a)
 const ground=(x:number,y:number):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((v-s)*x-(v+s)*y)*.5]
 c.save();c.translate(x,y);c.fillStyle='#19272570';c.beginPath()
 for(const [i,p] of ([[-2.15,-.90],[2.15,-.90],[2.15,.90],[-2.15,.90]] as S[]).entries()){const [x,y]=ground(p[0],p[1]);if(i)c.lineTo(x,y);else c.moveTo(x,y)}
 c.closePath();c.fill();c.drawImage(b.canvas,-b.canvas.width/2*off,-b.anchor*off,b.canvas.width*off,b.canvas.height*off)
 if(visual.occupants)paintSedanOccupants(c,zoom,a,visual.yaw,camera,visual.occupants,steerBand(visual.steer),visual.windows,visual.frontGlass,visual.rearGlass)
 c.restore()
}

/** Q1.2 native distinct road bodies. The old van/sedan emitters above are
 * intentionally untouched. These are metre-scale authored cross-sections,
 * not colour-swapped sedan sprites. */
type CivilBody={body:string,shade:string,roof:string,belt:string,bodyZ:number,axle:readonly [number,number],tyre:number,cab:[number,number,number,number],windows:[number,number,number,number][],bed?:true,doorCuts?:number[],handles?:number[],rails?:true,slider?:'both'|'right',highClearance?:true,coach?:true,cabHeight?:number,loadBody?:'ambulance'|'box'|'flatbed'}
const civilBodies:Record<Exclude<RoadVehicleKind,'sedan'>,CivilBody>={
 hatchback:{body:'#738d83',shade:'#4b6764',roof:'#a4b3a5',belt:'#344b48',bodyZ:.91,axle:roadWheelAxles('hatchback'),tyre:.32,cab:[-1.73,-1.45,.52,1.19],windows:roadCivilWindows.hatchback},
 coupe:{body:'#8c665b',shade:'#654b45',roof:'#ae9484',belt:'#443b38',bodyZ:.77,axle:roadWheelAxles('coupe'),tyre:.35,cab:[-1.34,-.67,.24,.92],windows:roadCivilWindows.coupe},
 pickup:{body:'#a09a72',shade:'#777753',roof:'#babb94',belt:'#535b47',bodyZ:1.04,axle:roadWheelAxles('pickup'),tyre:.44,cab:[-.58,-.40,.86,1.63],windows:roadCivilWindows.pickup,bed:true},
 wagon:{body:'#817f8a',shade:'#575b67',roof:'#b0adb5',belt:'#484d55',bodyZ:.91,axle:roadWheelAxles('wagon'),tyre:.34,cab:[-2.10,-1.88,.62,1.36],windows:roadCivilWindows.wagon,doorCuts:[-1.27,-.37,1.20],handles:[-.68,.51],rails:true},
 suv:{body:'#78886b',shade:'#4e604d',roof:'#adb69c',belt:'#3c4d42',bodyZ:1.13,axle:roadWheelAxles('suv'),tyre:.45,cab:[-2.11,-1.96,.79,1.46],windows:roadCivilWindows.suv,doorCuts:[-1.31,-.36,1.30],handles:[-.64,.64],rails:true,highClearance:true},
 minivan:{body:'#a69c89',shade:'#77766a',roof:'#c7c1af',belt:'#5a625b',bodyZ:1.04,axle:roadWheelAxles('minivan'),tyre:.38,cab:[-2.27,-2.09,1.04,1.90],windows:roadCivilWindows.minivan,doorCuts:[-1.46,-.14,1.72],handles:[-.91,.65],slider:'both'},
 minibus:{body:'#81959a',shade:'#5a7277',roof:'#b7c3bd',belt:'#486064',bodyZ:1.28,axle:roadWheelAxles('minibus'),tyre:.43,cab:[-2.72,-2.59,1.52,2.36],windows:roadCivilWindows.minibus,doorCuts:[.48,2.20],handles:[1.21],slider:'right',coach:true},
 ambulance:{body:'#c0bfae',shade:'#888f83',roof:'#d4d1bd',belt:'#63716a',bodyZ:1.14,axle:roadWheelAxles('ambulance'),tyre:.42,cab:[-.12,.04,1.42,2.30],windows:roadCivilWindows.ambulance,cabHeight:2.06,doorCuts:[.0,2.16],handles:[.65],loadBody:'ambulance'},
 boxtruck:{body:'#6d8a98',shade:'#4b626c',roof:'#a4b7b9',belt:'#334b51',bodyZ:1.20,axle:roadWheelAxles('boxtruck'),tyre:.48,cab:[.61,.80,1.88,2.83],windows:roadCivilWindows.boxtruck,cabHeight:2.27,doorCuts:[.74,2.68],handles:[1.28],loadBody:'box',highClearance:true},
 flatbed:{body:'#9c8c69',shade:'#6b6852',roof:'#bcb292',belt:'#4b5548',bodyZ:1.21,axle:roadWheelAxles('flatbed'),tyre:.48,cab:[.73,.91,2.02,2.95],windows:roadCivilWindows.flatbed,doorCuts:[.88,2.80],handles:[1.43],bed:true,loadBody:'flatbed',highClearance:true}
}
/** Visual steam emerges from the same native radiator/bonnet or cab-side
 * service hatch geometry and exactly the same quantized body yaw projection.
 * A far-facing cab hatch is conservatively occluded by its own cab. */
export function vehicleCoolingVentLocal(kind:'van'|RoadVehicleKind,open=false):V{
 if(kind==='van')return [2.22,0,open?1.10:1.074] // radiator block and closed bonnet seam
 if(kind==='sedan')return [1.29+(2.07-1.29)*.90,0,.87+(.83-.87)*.90+(open?.076:.020)]
 const d=civilBodies[kind],q=roadPrototype(kind),{halfLength:L,halfWidth:W}=q.bounds,Z=d.bodyZ
 if(roadServiceAccess(kind)==='cab-side')return [q.seats[0].doorX-.61,W*.965+.018,Z-.12+(open?.035:.020)] // actual roadCabHatch top edge
 const hinge=d.cab[3],tip=L-.125
 return [hinge+(tip-hinge)*.90,0,Z-.06*.90+(open?.076:.020)]
}
export function vehicleCoolingVent(kind:'van'|RoadVehicleKind,yaw:number,camera:number,open=false){
 if(!Number.isFinite(yaw)||!Number.isFinite(camera))return
 const view=turnIndex(yaw,camera),a=view*tau/viewCount,s=Math.sin(a),c=Math.cos(a),vx=c-s,vy=-(s+c)
 const [x,y,z]=vehicleCoolingVentLocal(kind,open)
 return {x:(c+s)*x+(c-s)*y,y:(vx*x+vy*y)*.5-z,view,visible:kind==='van'||roadServiceAccess(kind)!=='cab-side'||vy>.015}
}

/** Native rear axle and actual rubber contact width, shared only with
 * transient ground tread presentation. No new physical dimensions. */
const vanContact={axle:-1.47,side:.91,width:.24},sedanContact={axle:roadWheelAxles('sedan')[0],side:.838,width:.156}
const civilContacts=new Map<Exclude<RoadVehicleKind,'sedan'>,{axle:number,side:number,width:number}>()
export function vehicleTyreContact(kind:'van'|RoadVehicleKind){
 if(kind==='van')return vanContact;if(kind==='sedan')return sedanContact
 let v=civilContacts.get(kind);if(!v){const W=roadPrototype(kind).bounds.halfWidth;v={axle:civilBodies[kind].axle[0],side:W*.895,width:W*.21};civilContacts.set(kind,v)}return v
}
function civilGeometry(kind:Exclude<RoadVehicleKind,'sedan'>,powered:boolean,damage:number,cargoOpen=false,steer:SteerLook=0,serviceOpen=false,wheels:VanWheelLooks=normalWheels,radiatorFault=false,oilFilterFault=false,windows?:RoadWindowsRead,openDoors?:readonly number[],frontGlassState?:RoadFrontGlassRead,rearGlassState?:RoadRearGlassRead,headlightState?:RoadHeadlightRead,cargoDent:0|1|2=0,rearFolded=false,mud:0|1|2=0,burned=false){
 const base=civilBodies[kind],d=burned?{...base,body:scorched(base.body,'#413832',true),shade:scorched(base.shade,'#342e2a',true),roof:scorched(base.roof,'#64544a',true),belt:scorched(base.belt,'#292825',true)}:base,{halfLength:L,halfWidth:W,height:fullHeight}=roadPrototype(kind).bounds,H=d.cabHeight??fullHeight,Z=d.bodyZ,R=d.tyre,low=R*.78,nose=L-.025,rear=-nose,topWidth=W*.91,sideWidth=W*.965
 const [cr,rr,rf,cf]=d.cab,M:Facet[]=[],P=(p:V[],n:V,col:string,g=1,e=ink,w=.039)=>add(M,p,n,col,g,e,w)
 const rearFacet=(poly:V[],normal:V,slot:RoadRearGlassSlot,layer:number,stroke:number)=>{const look=roadFrontGlassLook(rearGlassState?.[slot]);P(poly,normal,look>=3?'#263632':glass,layer,ink,stroke);if(look)roadPaneDetail(M,poly,normal,look===4?2:look)}
 let backPane:V[]|undefined,stretcherOpening:{aperture:V[],leaves:V[][],z:number}|undefined
 const bodyFace=(x:number,yz:number[][],n:V,col:string,g=1,e=ink,w=.032)=>P(yz.map(([y,z])=>[x,y,z]),n,col,g,e,w)
 const cabinWidth=(z:number)=>topWidth-(z-Z)*.19
 const roofW=cabinWidth(H),pane=(xz:number[][],side:number,inset=0)=>xz.map(([x,z])=>[x,side*(cabinWidth(z)+inset),z] as V)
 const panes=d.windows.map(([a,b,c,e])=>[[a,Z+.065],[b,H-.095],[c,H-.095],[e,Z+.065]])
 const frontGlass=(sign:number)=>[[rf+.055,sign*.08,H-.08],[rf+.055,sign*(roofW-.095),H-.08],[cf-.10,sign*(topWidth-.10),Z+.10],[cf-.10,sign*.08,Z+.10]] as V[]
 for(const sign of [-1,1]){
  const n:V=[0,sign,0],py=(p:number[][],w=sideWidth)=>p.map(([x,z])=>[x,sign*w,z] as V)
  const side=(xz:number[][],col:string,g=1,w=sideWidth,e=ink,stroke=.035)=>P(py(xz,w),n,col,g,e,stroke)
  const edge=(xz:number[][],col=ink,w=.026,y=sideWidth+.005,g=3)=>line(M,py(xz,y),n,col,w,g)
  for(const a of d.axle){
   const wheelStart=M.length,raw=wheelLookAt(wheels,a,sign),look=(raw>=5?raw-5:raw) as WheelLook
   if(raw===3||raw===4){strippedWheel(M,a,sign,W,R,raw);continue}
   const ring=(r:number,w:number)=>Array.from({length:16},(_,i)=>[a+r*Math.cos(i*tau/16),w*sign,look===2&&r>R*.84?Math.max(R*.19,R+r*Math.sin(i*tau/16)):R+r*Math.sin(i*tau/16)] as V)
   const inner=ring(R,W*.79),outer=ring(R,W),th=ring(R*.93,W)
   for(let i=0;i<16;i++){const j=(i+1)%16,t=(i+.5)*tau/16;P([inner[i],inner[j],outer[j],outer[i]],[Math.cos(t),sign*.14,Math.sin(t)],i%2?'#313b3b':'#293335',0,rubber,.015)}
   P(outer,n,look===2?'#383c37':look===1?'#303b39':rubber,0,ink,.035);P(th,n,look===2?'#43473d':look===1?'#3d4b44':'#35403f',0,'#1c2929',.023);roadTyreWear(M,a,sign,W+.001,R,look);P(ring(R*.56,W+.001),n,'#666e68',0,'#9b9e8e',.025);P(ring(R*.24,W+.002),n,'#3e4b48',0,ink,.018)
   for(let i=0;i<5;i++){const t=i*tau/5;line(M,[[a+R*.25*Math.cos(t),sign*(W+.003),R+R*.25*Math.sin(t)],[a+R*.49*Math.cos(t),sign*(W+.003),R+R*.49*Math.sin(t)]],n,'#a5a79a',.023,0)}
   if(a>0)steerFront(M,wheelStart,a,sign*W*.895,steer,W);if(raw>=5)mountedJack(M,a,sign,W,R,true)
  }
  const sideStart=M.length
  const arch=(x:number)=>Array.from({length:9},(_,i)=>[x+(R+.055)*Math.cos(Math.PI-i*Math.PI/8),R+(R+.055)*Math.sin(Math.PI-i*Math.PI/8)])
  const [a,b]=d.axle,outline=[[rear,.48],[rear+.25,low],...arch(a),[a+R+.065,low],[b-R-.065,low],...arch(b),[nose-.21,low],[nose,.47],[nose,Z-.10],[cf,Z],[d.bed?cr:rear+.12,Z],[rear,Z-.05]]
  side(outline,d.body);side([[a+R+.08,low+.03],[b-R-.08,low+.03],[b-R-.04,low+.17],[a+R+.04,low+.17]],d.shade,2,sideWidth+.004)
  edge([[rear+.13,Z-.12],[nose-.13,Z-.15]],d.belt,.031)
  for(const x of d.axle)edge(arch(x),scorched('#b2b2a1','#77604e',burned),.027,sideWidth+.008)
  // Front fascia, roof silhouette and individually divided, inset windows.
  P(pane([[cr,Z],[rr,H-.055],[rr+.10,H],[rf-.08,H],[rf,H-.055],[cf,Z]],sign),[0,sign,.19],d.body)
  for(const [index,poly] of panes.entries()){
   const slot=roadWindowSlots(kind).find(k=>k.endsWith(sign>0?'-left':'-right')&&roadWindowPaneIndex(kind,Number(k.split('-')[0]))===index),look=slot?roadWindowLook(windows,slot):0,n:V=[0,sign,.19],face=pane(poly,sign,.005)
   P(face,n,look>=2?'#263632':'#3b5b5e',2,ink,.036)
   const [q0,q1,q2,q3]=poly,reflect=[[q1[0]+.045,q1[1]-.055],[q2[0]-.05,q2[1]-.055],[q2[0]-.03,q2[1]-.18],[q1[0]+.14,q1[1]-.23]]
   if(look<2)P(pane(reflect,sign,.009),n,'#849d97',3,'',0)
   if(look)roadPaneDetail(M,face,n,look)
  }
  // Different door cuts follow the real body layouts (hatch has rear pair,
  // coupe one elongated door, pickup an independent cab and cargo bed).
  const doorCuts=d.doorCuts??(kind==='hatchback'?[-1.42,-.40,1.05]:kind==='coupe'?[-.98,.78]:[-.43,1.44])
  for(const x of doorCuts)edge([[x,Z-.03],[x+.035,low+.18]],d.belt,.032)
  const handles=d.handles??(kind==='hatchback'?[-.66,.47]:kind==='coupe'?[.04]:[.30])
  for(const x of handles)side([[x,Z-.15],[x+.22,Z-.15],[x+.22,Z-.095],[x,Z-.095]],'#a7af9c',3,sideWidth+.01,ink,.018)
  side([[cf-.20,Z+.13],[cf+.045,Z+.12],[cf+.045,Z+.22],[cf-.19,Z+.225]],d.belt,3,W-.012,ink,.027)
  if(d.slider==='both'||d.slider==='right'&&sign===-1){
   const a=d.coach?-1.28:-1.46,doorEnd=d.coach?.48:-.14
   edge([[a,Z-.035],[a,low+.20],[doorEnd,low+.20],[doorEnd,Z-.035]],d.belt,.035,sideWidth+.012)
   side([[a-.15,Z-.065],[doorEnd+.055,Z-.065],[doorEnd+.055,Z-.115],[a-.15,Z-.115]],'#a9b5b1',4,sideWidth+.014,ink,.019)
   side([[a+.14,Z-.22],[a+.35,Z-.22],[a+.35,Z-.16],[a+.14,Z-.16]],d.belt,4,sideWidth+.014)
  }
  if(d.highClearance){for(const x of d.axle)edge(arch(x),d.belt,.075,sideWidth+.012,4);side([[a+R+.1,low+.08],[b-R-.1,low+.08],[b-R-.1,low+.17],[a+R+.1,low+.17]],'#394b43',4,sideWidth+.028)}
  if(d.coach)side([[rear+.13,Z-.19],[nose-.15,Z-.19],[nose-.15,Z-.29],[rear+.13,Z-.29]],'#c0c6b3',3,sideWidth+.009,'',0)
  if(d.bed){
   const railZ=Z+(d.loadBody==='flatbed'?.045:.16)
   side([[rear+.06,Z-.06],[cr-.08,Z-.06],[cr-.08,railZ],[rear+.06,railZ]],d.loadBody==='flatbed'?d.shade:d.body,1,sideWidth+.001)
   side([[rear+.04,railZ-.045],[cr-.07,railZ-.045],[cr-.07,railZ+.015],[rear+.04,railZ+.015]],d.shade,3,sideWidth+.006)
   edge([[rear+.15,Z-.28],[cr-.12,Z-.28]],d.belt,.037)
  }
  if(damage){const x=kind==='pickup'?cf+.20:nose-.39;side([[x,Z-.20],[nose-.06,Z-.33],[nose-.17,Z-.44],[x+.12,Z-.36]],d.shade,3,sideWidth+.012,ink,.024);edge([[x,Z-.19],[nose-.075,Z-.32]],'#c5b7a0',.032,sideWidth+.015)}
  if(damage===2){
   // The existing aggregate severe body condition is a visual metal-wear
   // band, NOT an invented impact location or a broken glass/tyre/lamp.
   // Keep the new fold inside the actual outer front metal, beyond the
   // front wheel arch. The native door partition below owns any overlap.
   const x0=Math.max(nose-.48,b+R+.065),x1=nose-.055,z0=Math.max(.49,low+.09,Z-.45),z1=Z-.14
   if(x1-x0>.10&&z1-z0>.065){
    const q=(u:number,v:number)=>[x0+(x1-x0)*u,z0+(z1-z0)*v],fold=[q(.04,.82),q(.27,.39),q(.51,.58),q(.95,.25)]
    side([...fold,q(.82,.08),q(.32,.08)],d.shade,4,sideWidth+.017,ink,.021)
    side([q(.27,.39),q(.51,.58),q(.95,.25),q(.69,.78),q(.40,.91)],d.belt,4,sideWidth+.018,d.shade,.018)
    edge(fold,d.roof,.027,sideWidth+.020,5)
   }
  }
  // Paint on the actual skin plane, including when its aperture is cut
  // and swung: an outward offset can add a pixel to the moving leaf.
  muddyMetal(M,sign,sideWidth,a+R+.11,b-R-.11,low+.07,Math.min(Z-.18,low+.35),d.body,mud)
  openNativeSideDoors(M,sideStart,kind,sign,openDoors)
 }
 // Distinct enclosed back hatch / sloped fastback deck / truly open bed.
 P([[rr+.10,-roofW,H],[rf-.08,-roofW,H],[rf-.08,roofW,H],[rr+.10,roofW,H]],atop,d.roof)
 if(d.rails){for(const sign of [-1,1]){const y=sign*(roofW-.12);line(M,[[rr+.23,y,H+.022],[rf-.22,y,H+.022]],atop,d.belt,.052,4);for(const x of [rr+.25,rf-.24])line(M,[[x,y-.055,H+.02],[x,y+.055,H+.02]],atop,d.shade,.055,4)}}
 P([[rf,-roofW,H-.055],[cf,-topWidth,Z],[cf,topWidth,Z],[rf,roofW,H-.055]],[1,0,1],d.body)
 const windLook=roadFrontGlassLook(frontGlassState),windNormal:V=[1,0,1]
 for(const sign of [-1,1]){const face=frontGlass(sign);P(face,windNormal,windLook>=3?'#263632':glass,2,ink,.035);if(windLook)roadPaneDetail(M,face,windNormal,windLook===4?2:windLook)}
 if(!serviceOpen||roadServiceAccess(kind)==='cab-side'){
 P([[cf,-topWidth,Z],[nose-.10,-topWidth*.90,Z-.06],[nose-.10,topWidth*.90,Z-.06],[cf,topWidth,Z]],[.05,0,1],d.roof)
 line(M,[[cf+.15,-topWidth*.73,Z+.004],[nose-.19,-topWidth*.69,Z-.055],[nose-.19,topWidth*.69,Z-.055],[cf+.15,topWidth*.73,Z+.004]],[.05,0,1],d.belt,.026,3)
 // Folded sheet-metal shading lies on the actual closed bonnet plane.
 // A cab-over has no normal bonnet; an open service panel never receives
 // this closed-panel art. Nothing changes the existing physical hull.
 if(damage===2&&!serviceOpen&&roadServiceAccess(kind)==='nose'&&nose-.10-cf>.16){
  // Keep the crease front-facing in the native facet visibility gate:
  // never paint it through the cabin roof from the rear.
  const q=(u:number,v:number):V=>[cf+(nose-.10-cf)*u,v*topWidth*(1-.10*u),Z-.06*u+.006],normal=front
  const fold=[q(.23,-.68),q(.47,-.34),q(.36,-.06),q(.56,.28),q(.43,.64)]
  P([...fold,q(.73,.52),q(.77,-.53)],normal,d.shade,3,ink,.022)
  P([q(.47,-.34),q(.36,-.06),q(.56,.28),q(.68,-.10)],normal,d.belt,4,d.shade,.018)
  line(M,fold,normal,d.roof,.031,4)
 }
 if(serviceOpen)roadCabHatch(M,roadPrototype(kind).seats[0].doorX,W,Z,d.body,d.shade)
 }else roadBonnet(M,cf,nose-.10,topWidth,topWidth*.90,Z,Z-.06,d.roof,d.shade,radiatorFault,oilFilterFault)
 if(!cargoOpen||d.bed||d.loadBody||kind==='coupe')P([[rr,-roofW,H-.055],[cr,-topWidth,Z],[cr,topWidth,Z],[rr,roofW,H-.055]],[-1,0,1],d.body)
 if(!d.bed&&!d.loadBody){
  const g:[[number,number,number],[number,number,number],[number,number,number],[number,number,number]]=[[rr-.02,-roofW+.10,H-.12],[cr+.08,-topWidth+.10,Z+.10],[cr+.08,topWidth-.10,Z+.10],[rr-.02,roofW-.10,H-.12]]
  if(!cargoOpen){
   backPane=g;rearFacet(g,[-1,0,1],'center',2,.036)
   P([[cr,-topWidth,Z],[rear+.07,-topWidth*.92,Z-.04],[rear+.07,topWidth*.92,Z-.04],[cr,topWidth,Z]],[-.05,0,1],d.roof)
   if(kind==='hatchback')bodyFace(rear+.018,[[-.55,Z-.24],[.55,Z-.24],[.55,Z-.09],[-.55,Z-.09]],back,d.shade,3,ink,.024)
  }else if(kind==='coupe'){
   rearFacet(g,[-1,0,1],'center',2,.036)
   P([[cr,-topWidth,Z],[rear+.07,-topWidth*.92,Z-.04],[rear+.07,topWidth*.92,Z-.04],[cr,topWidth,Z]],atop,'#263532',2,ink,.035)
   const tip=cr-(cr-rear)*.39,top=Z+(cr-rear)*.86
   P([[cr,-topWidth,Z],[tip,-topWidth*.91,top],[tip,topWidth*.91,top],[cr,topWidth,Z]],[-1,0,1],d.roof,3,ink,.041)
   for(const sign of [-1,1])line(M,[[rear+.19,sign*topWidth*.82,Z],[tip+.06,sign*topWidth*.82,top-.10]],[0,sign,0],d.belt,.038,4)
  }else{
   // A lifted tailgate, not a tinted shut window: dark rear opening, cargo
   // floor, actual glazing on rotated lid and struts at the sides.
   P([[rr,-roofW,H-.055],[cr,-topWidth,Z],[cr,topWidth,Z],[rr,roofW,H-.055]],[-1,0,1],'#293a39',2,ink,.040)
   P([[cr,-topWidth,Z],[rear+.07,-topWidth*.92,Z-.04],[rear+.07,topWidth*.92,Z-.04],[cr,topWidth,Z]],atop,'#455451',2,ink,.035)
   if(kind==='wagon'){
    // True interior is at the native rear row, viewed only through the
    // lifted hatch's real aperture. Hatch/struts still occlude it.
    const aperture:V[]=[[rr,-roofW+.055,H-.10],[cr,-topWidth+.055,Z+.01],[cr,topWidth-.055,Z+.01],[rr,roofW-.055,H-.10]]
    const inside=(poly:V[],normal:V,color:string,edge='#303e3c',weight=.025)=>{const f=facet(poly,normal,color,2.5,edge,weight);f.rearOpening=aperture;M.push(f)}
    const width=topWidth*.80,bx=-1.13,base=Z-.23,foldedTop=base+.045
    for(const side of [-1,1]){
     const lo=side===1?.018:-width,hi=side===1?width:-.018
     if(rearFolded){
      inside([[bx,lo,foldedTop],[bx+.69,lo,foldedTop+.008],[bx+.69,hi,foldedTop+.008],[bx,hi,foldedTop]],atop,'#69746c')
      inside([[bx,lo,foldedTop-.055],[bx,hi,foldedTop-.055],[bx,hi,foldedTop],[bx,lo,foldedTop]],back,'#4e5e56')
     }else{
      inside([[bx,lo,base],[bx+.12,lo,base+.43],[bx+.12,hi,base+.34],[bx,hi,base]],[-1,0,.26],'#67746e')
      const c=(lo+hi)/2
      inside([[bx+.115,c-.14,base+.34],[bx+.13,c-.14,base+.55],[bx+.13,c+.14,base+.47],[bx+.115,c+.14,base+.34]],back,'#596862')
     }
    }
   }
   const length=Math.hypot(H-Z,cr-rr),tip=rr-length*.91,top=H+length*.30
   const gate=(u:number,y:number):V=>[rr+(tip-rr)*u,y,H-.04+(top-H+.04)*u]
   P([gate(0,-roofW),gate(1,-topWidth),gate(1,topWidth),gate(0,roofW)],[-.3,0,1],d.body,3,ink,.042)
   rearFacet([gate(.13,-roofW+.10),gate(.70,-topWidth+.13),gate(.70,topWidth-.13),gate(.13,roofW-.10)],[-.3,0,1],'center',4,.036)
   for(const sign of [-1,1])line(M,[[cr+.07,sign*(topWidth-.07),Z+.09],gate(.68,sign*(topWidth-.08))],[0,sign,0],'#a0a999',.038,4)
  }
 }else if(d.bed){
  // Bed floor, inner walls, separate tailgate and lengthwise pressed ribs.
  // Flatbed has a raised deck and low curb, not a rescaled pickup box.
  const flat=d.loadBody==='flatbed',bedBack=rear+.105,bedFront=cr-.08,bedW=flat?topWidth-.075:topWidth-.13,bedZ=flat?Z+.005:Z-.16,rail=flat?Z+.045:Z+.16
  P([[bedBack,-bedW,bedZ],[bedFront,-bedW,bedZ],[bedFront,bedW,bedZ],[bedBack,bedW,bedZ]],atop,flat?'#776f5a':'#596459',2,ink,.033)
  for(let i=-3;i<=3;i++)line(M,[[bedBack+.035,i*bedW/4,bedZ+.005],[bedFront-.04,i*bedW/4,bedZ+.005]],atop,'#859085',.032,3)
  for(const sign of [-1,1]){
   P([[bedBack,sign*bedW,bedZ],[bedFront,sign*bedW,bedZ],[bedFront,sign*bedW,rail],[bedBack,sign*bedW,rail]],[0,-sign,0],d.shade,2,ink,.034)
   P([[bedBack,sign*bedW,rail],[bedFront,sign*bedW,rail],[bedFront,sign*sideWidth,rail],[bedBack,sign*sideWidth,rail]],atop,d.roof,3,ink,.032)
  }
  bodyFace(rear+.055,[[-topWidth,bedZ],[topWidth,bedZ],[topWidth,rail],[-topWidth,rail]],back,d.body,2)
  if(!flat)bodyFace(rear+.042,[[-topWidth*.68,Z-.06],[topWidth*.68,Z-.06],[topWidth*.68,Z+.09],[-topWidth*.68,Z+.09]],back,d.shade,3,ink,.025)
  if(flat){for(const x of [bedBack+.22,bedBack+.9,bedFront-.42])for(const sign of [-1,1])line(M,[[x,sign*sideWidth,bedZ-.015],[x,sign*sideWidth,bedZ+.10]],[0,sign,0],d.belt,.045,4)}
 }
 // Distinct truck/ambulance cargo module: independently shaped from
 // the cab. The ambulance has a higher medical compartment and subdued
 // medical markings; box truck is a separate tall industrial cargo box.
 if(d.loadBody==='ambulance'||d.loadBody==='box'){
  const medical=d.loadBody==='ambulance',bx=rear+.055,fx=cr-.14,bottom=Z-.13,top=fullHeight,Wb=sideWidth-.012,Rb=Wb-.07,body=scorched(medical?'#d5d2c0':'#b9c0b4','#4c4037',burned),shade=scorched(medical?'#a1a89b':'#87988f','#352d29',burned),rail=scorched(medical?'#925b50':'#586c6c','#493c34',burned)
  for(const sign of [-1,1]){
   const n:V=[0,sign,0],py=(points:number[][],width=Wb)=>points.map(([x,z])=>[x,sign*width,z] as V)
   P(py([[bx,bottom],[fx,bottom],[fx,top-.10],[fx-.11,top-.03],[bx+.11,top-.03],[bx,top-.12]]),n,body,1,ink,.043)
   P(py([[bx+.065,bottom+.035],[fx-.065,bottom+.035],[fx-.065,bottom+.19],[bx+.065,bottom+.19]],Wb+.003),n,shade,2,ink,.024)
   if(medical){
    const cx=(bx+fx)/2,cz=bottom+(top-bottom)*.55,r=.31,t=.105
    P(py([[bx+.08,bottom+.29],[fx-.08,bottom+.29],[fx-.08,bottom+.41],[bx+.08,bottom+.41]],Wb+.005),n,rail,3,'',0)
    P(py([[cx-t,cz-r],[cx+t,cz-r],[cx+t,cz-t],[cx+r,cz-t],[cx+r,cz+t],[cx+t,cz+t],[cx+t,cz+r],[cx-t,cz+r],[cx-t,cz+t],[cx-r,cz+t],[cx-r,cz-t],[cx-t,cz-t]],Wb+.007),n,'#a24e45',4,'#81443a',.017)
    P(py([[fx-.61,top-.59],[fx-.19,top-.59],[fx-.19,top-.22],[fx-.61,top-.22]],Wb+.006),n,glass,3,ink,.028)
    line(M,py([[fx-.58,top-.27],[fx-.23,top-.27]],Wb+.007),n,'#819d99',.032,4)
    line(M,py([[fx-.72,bottom+.17],[fx-.72,top-.15]],Wb+.006),n,'#92998b',.025,3)
   }else{
    // Real corrugated closed cargo module, not a high roof on the old cab.
    for(let i=1;i<=5;i++){const x=bx+(fx-bx)*i/6;line(M,py([[x,bottom+.19],[x,top-.14]],Wb+.004),n,'#9aa89b',.022,2)}
    P(py([[bx+.09,top-.25],[fx-.09,top-.25],[fx-.09,top-.14],[bx+.09,top-.14]],Wb+.006),n,'#d0d3bd',3,'',0)
   }
  }
  P([[bx+.11,-Rb,top],[fx-.11,-Rb,top],[fx-.11,Rb,top],[bx+.11,Rb,top]],atop,scorched('#d4d7c5','#64544a',burned),1,ink,.043)
  bodyFace(fx,[[-Wb,bottom],[Wb,bottom],[Wb,top-.10],[-Wb,top-.10]],front,shade)
  bodyFace(bx,[[-Wb,bottom],[Wb,bottom],[Wb,top-.12],[-Wb,top-.12]],back,body)
  if(medical){
   if(!cargoOpen){
    for(const sign of [-1,1])rearFacet([[sign*.10,top-.69],[sign*(Wb-.12),top-.69],[sign*(Wb-.12),top-.26],[sign*.10,top-.26]].map(([y,z])=>[bx-.009,y,z] as V),back,sign>0?'left':'right',3,.036)
    bodyFace(bx-.011,[[-Wb+.06,bottom+.29],[Wb-.06,bottom+.29],[Wb-.06,bottom+.41],[-Wb+.06,bottom+.41]],back,rail,3,'',0)
    line(M,[[bx-.013,0,bottom+.08],[bx-.013,0,top-.18]],back,'#718077',.037,4)
    for(const sign of [-1,1])bodyFace(bx-.014,[[sign*.05,bottom+.67],[sign*.22,bottom+.67],[sign*.22,bottom+.76],[sign*.05,bottom+.76]],back,'#59675e',4,ink,.018)
   }else{
    const w=Wb-.105;bodyFace(bx-.012,[[-w,bottom+.12],[w,bottom+.12],[w,top-.19],[-w,top-.19]],back,'#283b39',2,ink,.038)
    const aperture:V[]=[[-w+.025,bottom+.14],[w-.025,bottom+.14],[w-.025,top-.21],[-w+.025,top-.21]].map(([y,z])=>[bx-.014,y,z]);const z=bottom+.30,lo=stretcherX-stretcherLength/2,hi=stretcherX+stretcherLength/2,half=stretcherWidth/2
    stretcherOpening={aperture,leaves:[],z}
    const inside=(poly:V[],normal:V,color:string,edge='#303e3c',weight=.023)=>{const f=facet(poly,normal,color,2.5,edge,weight);f.rearOpening=aperture;M.push(f)}
    // True fixed low stretcher frame, mattress and foot rail; the original
    // opaque medical compartment and both moving leaves still occlude it.
    inside([[lo,-half,z],[hi,-half,z],[hi,half,z],[lo,half,z]],atop,'#a4a78d')
    inside([[lo,-half,z-.12],[lo,half,z-.12],[lo,half,z],[lo,-half,z]],back,'#64776b')
    for(const side of [-1,1]){inside([[lo,side*half,z-.14],[hi,side*half,z-.14],[hi,side*half,z-.09],[lo,side*half,z-.09]],[0,side,0],'#8b9b8c');inside([[lo+.08,side*half,z-.15],[lo+.17,side*half,z-.15],[lo+.17,side*half,bottom+.10],[lo+.08,side*half,bottom+.10]],[0,side,0],'#76877e')}
    for(const sign of [-1,1]){
     const n:V=[-.35,sign,0],door=(u:number,z:number):V=>[bx-u*w*.94,sign*(w-u*.24),z]
     const leaf=[door(0,bottom+.08),door(1,bottom+.08),door(1,top-.16),door(0,top-.16)];stretcherOpening.leaves.push(leaf);P(leaf,n,body,3,ink,.039)
     rearFacet([door(.13,top-.69),door(.85,top-.69),door(.85,top-.27),door(.13,top-.27)],n,sign>0?'left':'right',4,.025)
     P([door(.04,bottom+.29),door(.96,bottom+.29),door(.96,bottom+.41),door(.04,bottom+.41)],n,rail,4,'',0)
    }
   }
   // Static red marker on the cab roof: decorative emergency identity,
   // not a fake flashing siren or an unsupported gameplay function.
   P([[rf-.23,-roofW*.65,H+.03],[rf-.08,-roofW*.65,H+.03],[rf-.08,roofW*.65,H+.03],[rf-.23,roofW*.65,H+.03]],atop,'#854b45',4,ink,.022)
  }else{
   const w=Wb-.13;bodyFace(bx-.012,[[-w,bottom+.13],[w,bottom+.13],[w,top-.17],[-w,top-.17]],back,cargoOpen?'#263c37':shade,2,ink,.035)
   if(cargoOpen){
    bodyFace(bx-.016,[[-w,top-.49],[w,top-.49],[w,top-.17],[-w,top-.17]],back,shade,3,ink,.028)
    for(let i=0;i<2;i++)line(M,[[bx-.019,-w+.025,top-.32-i*.11],[bx-.019,w-.025,top-.32-i*.11]],back,'#657a73',.025,4)
   }else{
    for(let z=bottom+.22;z<top-.19;z+=.15)line(M,[[bx-.016,-w+.025,z],[bx-.016,w-.025,z]],back,'#657a73',.025,3)
    bodyFace(bx-.019,[[-.18,bottom+.19],[.18,bottom+.19],[.18,bottom+.31],[-.18,bottom+.31]],back,'#c6cbb9',4,ink,.027)
   }
  }
 }
 // Unique headlamp/grille proportions with dark bumpers and rear lights.
 const tallFront=kind==='pickup'||d.highClearance||d.coach||!!d.loadBody, lamp=kind==='coupe'?.20:tallFront?.30:.25,bumper=tallFront?.23:.14
 bodyFace(nose,[[-topWidth,Z-.36],[topWidth,Z-.36],[topWidth,Z-.085],[-topWidth,Z-.085]],front,d.body)
 bodyFace(nose+.013,[[-topWidth*.96,Z-.37],[topWidth*.96,Z-.37],[topWidth*.96,Z-.37+bumper],[-topWidth*.96,Z-.37+bumper]],front,d.belt,2,ink,.038)
 // A cab-over's only front-facing added cue is the folded real lower
 // bumper lip; keep it strictly below the grille and both installed lamps.
 // The large upper metal, cabin glazing and all component states are exact.
 if(damage===2&&roadServiceAccess(kind)==='cab-side'){
  const q=(u:number,v:number):V=>[nose+.016,topWidth*u,Z-.364+v*.035]
  const fold=[q(-.78,.73),q(-.44,.22),q(-.11,.79),q(.32,.30),q(.73,.69)]
  P([...fold,q(.66,.06),q(-.64,.06)],front,d.shade,3,'',0)
  line(M,fold,front,d.roof,.021,4)
 }
 bodyFace(nose+.016,[[-topWidth*.48,Z-.31],[topWidth*.48,Z-.31],[topWidth*.48,Z-.12],[-topWidth*.48,Z-.12]],front,'#303f3c',3,ink,.027)
 for(let i=0;i<3;i++)line(M,[[nose+.019,-topWidth*.43,Z-.27+i*.05],[nose+.019,topWidth*.43,Z-.27+i*.05]],front,'#8e9c90',.024,4)
 for(const sign of [-1,1]){
  const lampLook=roadHeadlightLook(headlightState,sign>0?'left':'right',powered);bodyFace(nose+.019,[[sign*(topWidth*.55),Z-.32],[sign*(topWidth*.91),Z-.32],[sign*(topWidth*.91),Z-.32+lamp],[sign*(topWidth*.55),Z-.32+lamp]],front,lampLook===4?'#34403d':lampLook===2?'#f4df9b':lampLook===3?'#b9aa72':'#c0c3ad',3,ink,.027)
  if(lampLook===1||lampLook>=3)line(M,[[nose+.023,sign*topWidth*.58,Z-.30],[nose+.023,sign*topWidth*.72,Z-.32+lamp*.54],[nose+.023,sign*topWidth*.87,Z-.32+lamp*.92]],front,lampLook===4?'#9caea3':'#756c59',.022,4)
  bodyFace(rear-.014,[[sign*topWidth*.54,Z-.32],[sign*topWidth*.90,Z-.32],[sign*topWidth*.90,Z-.17],[sign*topWidth*.54,Z-.17]],back,'#984d3e',3,ink,.026)
 }
 bodyFace(rear-.01,[[-topWidth,Z-.42],[topWidth,Z-.42],[topWidth,Z-.31],[-topWidth,Z-.31]],back,d.belt,2,ink,.032)
 if(cargoDent){rearCargoDent(M,rear-.025,topWidth*.95,Z-.415,Z-.315,cargoDent);if(d.bed&&d.loadBody!=='flatbed')rearCargoDent(M,rear+.035,topWidth*.65,Z-.055,Z+.085,cargoDent)}
 return {facets:M,panes,frontGlass,backPane,pane,body:d,stretcherOpening}
}
const civilSprites=new Map<string,{canvas:OffscreenCanvas|HTMLCanvasElement,anchor:number}>(),civilModels=new Map<string,ReturnType<typeof civilGeometry>>()
function paintCivilOccupants(c:CanvasRenderingContext2D,zoom:number,a:number,yaw:number,camera:number,kind:Exclude<RoadVehicleKind,'sedan'>,geometry:ReturnType<typeof civilGeometry>,occupants:Partial<Record<number,OccupantArt>>,steer:SteerLook=0,windows?:RoadWindowsRead,frontGlass?:RoadFrontGlassRead,rearGlass?:RoadRearGlassRead){
 const s=Math.sin(a),v=Math.cos(a),vx=v-s,vy=-(v+s),side=vy>0?1:-1,turn=cameraTurn(yaw,camera),model=roadPrototype(kind)
 const project=([x,y,z]:V):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((vx*x+vy*y)*.5-z)]
 function bust(seat:number,poly:V[],alpha=.87){const actor=occupants[seat];if(!actor)return
  const pts=poly.map(project),cent=pts.reduce((p,q)=>[p[0]+q[0]/pts.length,p[1]+q[1]/pts.length] as S,[0,0] as S),h=zoom*1.35
  c.save();c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.clip();c.globalAlpha=alpha
  paintSeatedPerson(c,cent[0],cent[1],h,actor,turn,seat===0,steer)
  c.globalAlpha=1;if(alpha<.95){c.fillStyle='#365d6038';c.fillRect(cent[0]-zoom,cent[1]-zoom,zoom*2,zoom*2)}c.restore()
 }
 const frontal=vx>.27&&vx>=Math.abs(vy)*.8
 // The ambulance has one actual centre bench rider behind the two native
 // windshield halves. The existing opaque centre strip must remain solid;
 // draw a single rig through both real panes, before the outer occupants.
 const middle=kind==='ambulance'?occupants[2]:undefined
 function centerBust(polys:V[][],alpha:number,sideView=false){
  if(!middle)return
  const all=polys.flat(),center=all.reduce((q,p)=>[q[0]+p[0]/all.length,q[1]+p[1]/all.length,q[2]+p[2]/all.length] as V,[0,0,0] as V);if(sideView)center[1]=0
  const [x,y]=project(center),h=zoom*1.35
  c.save();c.beginPath();for(const poly of polys)poly.map(project).forEach(([a,b],i)=>i?c.lineTo(a,b):c.moveTo(a,b)),c.closePath();c.clip();c.globalAlpha=alpha
  paintSeatedPerson(c,x,y,h,middle,turn,false,0)
  // Keep the new centre contribution strictly to the actual rider, not
  // another tint over the full old glass background.
  c.restore()
 }
 if(frontal){const alpha=roadFrontGlassAlpha(frontGlass)??.87;if(middle)centerBust([geometry.frontGlass(1),geometry.frontGlass(-1)],alpha);bust(0,geometry.frontGlass(1),alpha);bust(1,geometry.frontGlass(-1),alpha)}
 else if(middle&&Math.abs(vy)>.18&&!(vx<-.27&&-vx>=Math.abs(vy)*.8)&&!occupants[side===1?0:1]){const index=roadWindowPaneIndex(kind,0),poly=index===undefined?undefined:geometry.panes[index];if(poly)centerBust([geometry.pane(poly,side,.009)],roadWindowLook(windows,roadWindowSlot(0,side))>=2?.98:.87,true)}
 // Only actual rear passengers in a genuine visible rear aperture. Original
 // intact art stays identical; no fake passenger in medical cargo/empty seats.
 const rearward=vx<-.27&&-vx>=Math.abs(vy)*.8&&geometry.backPane&&roadFrontGlassLook(rearGlass?.center)>=3,backRow=model.seats.at(-1)!.row
 if(rearward&&backRow>0){const poly=geometry.backPane!,lo=poly[0],lm=poly[1],rm=poly[2],hi=poly[3],topMid:V=[(lo[0]+hi[0])/2,0,(lo[2]+hi[2])/2],floorMid:V=[(lm[0]+rm[0])/2,0,(lm[2]+rm[2])/2];for(const [seat,spec] of model.seats.entries())if(spec.row===backRow)bust(seat,spec.windowSide>0?[topMid,floorMid,rm,hi]:[lo,lm,floorMid,topMid],.98)}
 if(Math.abs(vy)>.18){
  for(const [seat,spec] of model.seats.entries()){
   if(spec.center||spec.windowSide!==side||spec.row===0&&frontal||rearward&&spec.row===backRow)continue
   const index=roadWindowPaneIndex(kind,spec.row),poly=index===undefined?undefined:geometry.panes[index];if(poly)bust(seat,geometry.pane(poly,side,.009),roadWindowLook(windows,roadWindowSlot(spec.row,side))>=2?.98:.87)
  }
 }
}
type StretcherArt={occupied:true,patient?:OccupantArt}
function paintStretcherRider(c:CanvasRenderingContext2D,zoom:number,a:number,geometry:ReturnType<typeof civilGeometry>,art:StretcherArt){
 const open=geometry.stretcherOpening,s=Math.sin(a),v=Math.cos(a),vx=v-s,vy=-(v+s);if(!open||vx>=-.27||-vx<Math.abs(vy)*.55)return
 const project=([x,y,z]:V):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((vx*x+vy*y)*.5-z)]
 const path=(poly:V[])=>{poly.map(project).forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath()}
 // Existing real rear aperture only. Subtract each actual wing separately
 // (no parity overlap) so the body never paints over the open door metal.
 c.save();c.beginPath();path(open.aperture);c.clip();for(const leaf of open.leaves){c.beginPath();c.rect(-zoom*6,-zoom*6,zoom*12,zoom*12);path(leaf);c.clip('evenodd')}
 const z=open.z+.09,head=project([stretcherX+.78,0,z]),foot=project([stretcherX-.78,0,z]);c.globalAlpha=.90
 if(art.patient)paintRestingPerson(c,head,foot,art.patient.look,art.patient.clothing,0)
 else {c.beginPath();path([[stretcherX-.79,-.23,z],[stretcherX+.58,-.26,z],[stretcherX+.78,-.13,z],[stretcherX+.78,.13,z],[stretcherX+.58,.26,z],[stretcherX-.79,.23,z]]);c.fillStyle='#777b6d';c.fill();c.strokeStyle='#4b5952';c.lineWidth=.8;c.stroke()}
 c.restore()
}
export function paintRoadVehicle(c:CanvasRenderingContext2D,x:number,y:number,zoom:number,camera:number,kind:RoadVehicleKind,visual:{yaw:number,powered:boolean,condition:number,burned?:true,bodyMudBand?:1|2,cargoBlocked?:number,rearFolded?:boolean,cargoOpen?:boolean,serviceOpen?:boolean,wheelLooks?:VanWheelLooks,radiatorFault?:boolean,oilFilterFault?:boolean,windows?:RoadWindowsRead,frontGlass?:RoadFrontGlassRead,rearGlass?:RoadRearGlassRead,headlights?:RoadHeadlightRead,openDoors?:readonly number[],steer?:SteerLook,occupants?:Partial<Record<number,OccupantArt>>,stretcher?:StretcherArt}){
 if(kind==='sedan'){paintSedan(c,x,y,zoom,camera,visual);return}
 const open=!!visual.cargoOpen&&!civilBodies[kind].bed,view=turnIndex(visual.yaw,camera),damage=visual.condition<45?2:visual.condition<75?1:0,mud=mudLook(visual.bodyMudBand),cargoDent=cargoDentBand(visual.cargoBlocked),steer=steerBand(visual.steer),wheels=visual.wheelLooks??normalWheels,wheelKey=wheels.some(Boolean)?':wheels'+wheels.join(''):'',modelKey=kind+':'+Number(visual.powered)+':'+damage+(open?':open':'')+(open&&kind==='wagon'&&visual.rearFolded?':rearFolded':'')+(steer?':steer'+steer:'')+(visual.serviceOpen?':service':'')+wheelKey+(visual.serviceOpen&&visual.radiatorFault&&roadServiceAccess(kind)==='nose'?':radiatorFault':'')+(visual.serviceOpen&&visual.oilFilterFault&&roadServiceAccess(kind)==='nose'?':oilFilterFault':'')+roadWindowArtKey(kind,visual.windows)+roadDoorArtKey(visual.openDoors)+roadFrontGlassArtKey(visual.frontGlass)+roadRearGlassArtKey(kind,visual.rearGlass)+roadHeadlightArtKey(visual.headlights)+(cargoDent?':cargoDent'+cargoDent:'')+mudKey(mud)+burnKey(visual.burned),key=view+':'+modelKey,model=roadPrototype(kind),{halfLength:L,halfWidth:W,height:H}=model.bounds
 let geometry=civilModels.get(modelKey);if(!geometry){geometry=civilGeometry(kind,visual.powered,damage,open,steer,visual.serviceOpen,wheels,visual.radiatorFault,visual.oilFilterFault,visual.windows,visual.openDoors,visual.frontGlass,visual.rearGlass,visual.headlights,cargoDent,open&&kind==='wagon'&&!!visual.rearFolded,mud,visual.burned===true);if(civilModels.size>=24)civilModels.delete(civilModels.keys().next().value!);civilModels.set(modelKey,geometry)}
 let stored=civilSprites.get(key)
 if(stored){civilSprites.delete(key);civilSprites.set(key,stored)}else{
  const priorR=Math.SQRT2*Math.hypot(L+(open?1.05:0),W),extent=visual.openDoors?.length?nativeDoorExtent(geometry.facets,priorR,H):undefined,radius=extent?.radius??priorR,w=Math.ceil((radius*2+.28)*density),visualH=extent?.visualH??(visual.serviceOpen?geometry.facets.reduce((h,f)=>f.pts.reduce((z,p)=>Math.max(z,p[2]),h),H):H),anchor=Math.ceil((radius*.5+visualH+.15+(open?.55:0))*density),h=anchor+Math.ceil((radius*.5+.15)*density)
  const b=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h}),g=b.getContext('2d') as Surface|null;if(!g)return
  g.translate(w/2,anchor);g.scale(density,density);renderView(g,geometry.facets,view)
  if(civilSprites.size>=48)civilSprites.delete(civilSprites.keys().next().value!);stored={canvas:b,anchor};civilSprites.set(key,stored)
 }
 const off=zoom/density,a=view*tau/viewCount,s=Math.sin(a),v=Math.cos(a),b=stored.canvas
 const ground=(x:number,y:number):S=>[zoom*((v+s)*x+(v-s)*y),zoom*((v-s)*x-(v+s)*y)*.5]
 c.save();c.translate(x,y);c.fillStyle='#19272570';c.beginPath()
 for(const [i,p] of ([[-L,-W],[L,-W],[L,W],[-L,W]] as S[]).entries()){const [x,y]=ground(p[0],p[1]);if(i)c.lineTo(x,y);else c.moveTo(x,y)}
 c.closePath();c.fill();c.drawImage(b,-b.width/2*off,-stored.anchor*off,b.width*off,b.height*off)
 if(visual.occupants)paintCivilOccupants(c,zoom,a,visual.yaw,camera,kind,geometry,visual.occupants,steerBand(visual.steer),visual.windows,visual.frontGlass,visual.rearGlass)
 if(kind==='ambulance'&&visual.stretcher?.occupied)paintStretcherRider(c,zoom,a,geometry,visual.stretcher)
 c.restore()
}
