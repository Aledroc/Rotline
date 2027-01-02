import type {World} from '../sim.ts'
import type {DistrictTools,CotSleeper} from '../district-view.ts'
import {paintRestingPerson} from '../inventory/bedding-art.ts'
import {distance,stream,type XY} from '../worldgen/spatial.ts'
import {outlinePath} from '../worldgen/shape.ts'
import {isOpen,pointOf,sceneOf,siteFor,traversable,type Plan,type Position} from '../worldgen/scene.ts'
import {zoneAt} from './layout.ts'
import {observedRooms,partitionVisibility} from './room-memory.ts'
import {unproject,corners,width,depth} from './geometry.ts'
import {palette} from './presets.ts'
import {centre} from './geometry.ts'
import {roomFinish,type Finish} from './finishes.ts'
import {furnitureLook} from './fixture-look.ts'
import {kitchenStove,stoveTicks} from '../inventory/stove.ts'
import type {Fixture,Interior,Partition,Zone} from './model.ts'

function rect(c:CanvasRenderingContext2D,shade:string,points:number[][],stroke?:string,weight=1){
 c.beginPath()
 for(const [x,y] of points)c.lineTo(x,y)
 c.closePath();c.fillStyle=shade;c.fill()
 if(stroke){c.lineWidth=weight;c.strokeStyle=stroke;c.stroke()}
}
function line(c:CanvasRenderingContext2D,color:string,w:number,a:number[],b:number[]){
 c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
/** Depth-sorted furniture uses its actual oriented footprint. Coordinates below are fractions
 * across a model and from front to back. Height is in metres. */
function model(w:World,v:Fixture,f:Interior,highlight:boolean,tools:DistrictTools,resting?:CotSleeper){
 const {c,xy,k,glow}=tools
 let hidden=false
 const {bounds:b,front:n,kind}=v
 const state=w.geo?.changes[v.id]
 const high=palette[kind].height
 const facingX=n.x!==0
 const span=facingX?depth(b):width(b),thick=facingX?width(b):depth(b)
 const project=(x:number,y:number,h=0)=>{
  const p=unproject(f.frame,{
   x:(b.left+b.right)/2+n.y*(x-.5)*span+n.x*(.5-y)*thick,
   y:(b.top+b.bottom)/2-n.x*(x-.5)*span+n.y*(.5-y)*thick})
  return xy(p.x,p.y,h)
 }
 const pts=(left:number,bottom:number,right:number,top:number,h=0)=>[
  project(left,bottom,h),project(right,bottom,h),project(right,top,h),project(left,top,h)]
 const frontShown=project(.5,0)[1]>project(.5,1)[1]
 const rightShown=project(1,.5)[1]>project(0,.5)[1]
 const side=frontShown?0:1
 const face=(x1:number,z1:number,x2:number,z2:number,col:string,t=side)=>{
  rect(c,col,[project(x1,t,z1),project(x2,t,z1),project(x2,t,z2),project(x1,t,z2)])
 }
 const solid=(l:number,d:number,r:number,t:number,low:number,h:number,top:string,front:string,edge:string)=>{
  const x=rightShown?r:l
  rect(c,edge,[project(x,d,low),project(x,t,low),project(x,t,h),project(x,d,h)])
  face(l,low,r,h,front,frontShown?d:t)
  rect(c,top,pts(l,d,r,t,h))
 }
 const mark=(a:number,b:number,u:number,v:number,h:number,col:string)=>rect(c,col,pts(a,b,u,v,h))
 const look=furnitureLook(f,v),shape=look.shape,wood=look.wood,metal=look.metal,cloth=shape==='native'?['#577d73','#305955','#274342'] as const:look.fabric
 const red='#d37854',honey='#f0bd73',pale='#eedfbe',charcoal='#1c3338',sea='#70d2c3'
 const empty=state?.empty||v.binding==='main'&&siteFor(w,f.id)?.empty||
  v.binding==='case'&&w.caseTaken||v.binding==='service'&&w.sites[4].empty
 const data=palette[kind]
 const med=['medicine','pharmacy','trolley','rescue','tray'].includes(kind)
 const lamp=v.binding==='main'&&f.id===w.sites[0].plan
 c.save()
 c.lineJoin='round'
 rect(c,'#071c2347',pts(-.07,-.12,1.12,1.09))
 rect(c,'#061b1e33',pts(0,-.04,1.02,1.02))
 if(kind==='steps'){
  const descending=v.link?.every(other=>(sceneOf(w)?.plans.get(other)?.level??0)<=f.level)
  const count=9
  if(descending){
   mark(0,0,1,1,.02,'#142128')
   for(let j=0;j<count;j++){
    const col=['#c2af90','#afa689','#9a9782','#828672','#657367','#56655b','#485754','#364344','#253239'][j]
    mark(.08,j/count,.92,(j+.75)/count,.025,col)
   }
   for(const s of [.04,.96]){
    for(const t of [0,.5,1])line(c,'#374644',k*.08,project(s,t),project(s,t,.93))
    line(c,'#c6af82',k*.11,project(s,0,.93),project(s,1,.93))
   }
   line(c,'#ffcb71',k*.1,project(0,0),project(1,0))
  }else{
  for(let i=0;i<count;i++){
   const j=frontShown?count-i-1:i
   const h=(j+1)*.205
   solid(0,j/count,1,(j+1)/count,0,h,j%2?'#b6ad91':'#c9b99a','#67685b','#495653')
   line(c,j===0?'#ffcd72':'#f8e6bf',k*.045,project(0,j/count,h),project(1,j/count,h))
  }
  for(const s of [.04,.96]){
   for(const t of [0,.5,1])line(c,'#394743',k*.07,project(s,t,t*1.72),project(s,t,.85+t*1.72))
   line(c,'#3f514e',k*.125,project(s,0,.85),project(s,1,2.57))
   line(c,'#d7b97e',k*.046,project(s,0,.92),project(s,1,2.64))
  }
  }
  mark(.42,-.45,.58,-.2,.015,honey)
  rect(c,honey,[project(.26,-.23),project(.74,-.23),project(.5,-.05)])
 }else if(kind==='cot'){
  const medical=shape==='clinical-rail'||shape==='clinical-platform',platform=shape==='platform-bed'||shape==='clinical-platform',iron=shape==='iron-bed'||shape==='clinical-rail'
  const frame=iron||medical?metal:wood,blanket=look.fabric
  if(platform){
   solid(.05,.05,.95,.95,.14,high-.14,...frame)
   if(!medical){const x=rightShown?.94:.06;for(const y of [.10,.55]){rect(c,wood[1],[project(x,y,.19),project(x,y+.36,.19),project(x,y+.36,.41),project(x,y,.41)]);line(c,pale,k*.04,project(x,y+.13,.31),project(x,y+.24,.31))}}
  }else{
   for(const i of [.05,.88])for(const j of [.07,.86])solid(i,j,i+.07,j+.07,0,.34,...frame)
   solid(.03,.03,.97,.97,.28,high-.15,...frame)
  }
  solid(.025,.035,.975,.965,high-.16,high,pale,'#b3bfa9','#80928b')
  solid(.29,.05,.96,.95,high,high+.022,...blanket)
  if(look.detail===1){for(const y of [.13,.47,.79])mark(.32,y,.93,y+.045,high+.025,blanket[0]);mark(.31,.05,.35,.95,high+.025,blanket[2])}
  else if(look.detail===2){for(const x of [.39,.60,.81])mark(x,.07,x+.035,.93,high+.025,blanket[1]);mark(.29,.45,.96,.50,high+.025,blanket[0])}
  else {mark(.32,.07,.38,.94,high+.025,blanket[0]);mark(.85,.07,.91,.94,high+.025,blanket[2])}
  solid(.035,.14,.225,.86,high,high+.09,'#f4efd6','#b9bca6','#9b9f8a')
  // Same actual projected mattress coordinates as its pillow and blanket.
  // Paint native body before the existing head/footboards and safety rails.
  if(resting){
   const paint=()=>paintRestingPerson(c,project(.12,.5,high+.11),project(.90,.5,high+.075),resting.look,resting.gear,w.t*.05)
   const yaw=Math.atan2(n.y*f.frame.right.y-n.x*f.frame.up.y,n.y*f.frame.right.x-n.x*f.frame.up.x)
   if(resting.mask)hidden=resting.mask(v.centre,yaw,span/2,thick/2,high+.18,paint);else paint()
  }
  if(iron){
   for(const x of [.02,.98]){for(const y of [.07,.93])solid(x-.015,y-.025,x+.015,y+.025,.22,high+.20,...metal);line(c,metal[0],k*.055,project(x,.07,high+.18),project(x,.93,high+.18));for(const y of [.27,.50,.73])line(c,metal[1],k*.045,project(x,y,high-.05),project(x,y,high+.17))}
  }else if(shape==='slatted-bed'){
   for(const x of [0,.96]){solid(x,.02,x+.04,.98,.20,high+.15,...wood);for(const y of [.12,.36,.61,.85])line(c,wood[0],k*.035,project(x,y,.43),project(x,y,high+.13))}
  }else solid(0,.03,.07,.97,.22,high+.15,...frame)
  if(medical){for(const y of [.04,.96]){line(c,metal[1],k*.075,project(.32,y,high),project(.32,y,high+.21));line(c,metal[1],k*.075,project(.92,y,high),project(.92,y,high+.21));line(c,metal[0],k*.075,project(.32,y,high+.21),project(.92,y,high+.21))}}
 }else if(kind==='couch'){
  const exam=shape==='exam-frame'||shape==='exam-padded',fabric=look.fabric
  if(exam){
   for(const i of [.05,.9])for(const j of [.08,.86])solid(i,j,i+.055,j+.06,0,high-.20,...metal)
   if(shape==='exam-padded')solid(.08,.10,.92,.90,.12,high-.22,...metal)
   solid(.01,.05,.99,.95,high-.18,high-.06,...fabric);solid(.04,.05,.29,.95,high-.06,high+.02,...fabric)
   line(c,fabric[0],k*.045,project(.29,.08,high-.055),project(.29,.92,high-.055))
  }else{
   const woodArm=shape==='wood-arm-sofa',low=shape==='low-sofa',bottom=low?.08:.22,seat=low?.40:.49,arm=woodArm?.59:.67
   if(low)solid(.04,.04,.96,.96,0,.13,...wood)
   else for(const i of [.05,.9])for(const j of [.07,.85])solid(i,j,i+.07,j+.07,0,bottom,...(woodArm?wood:metal))
   solid(.01,.02,.99,.98,bottom,seat-.07,...fabric)
   const count=low?2:3,span=.84/count
   for(let i=0;i<count;i++)solid(.08+i*span,.07,.08+(i+1)*span-.025,.82,seat-.07,seat+.055,...fabric)
   solid(.03,.82,.97,.98,seat-.04,high,...fabric)
   if(woodArm){for(const x of [.015,.925]){solid(x,.08,x+.06,.90,.25,arm,...wood);for(const y of [.10,.83])solid(x,y,x+.07,y+.05,bottom,.55,...wood)}}
   else for(const x of [.015,.925])solid(x,.05,x+.06,.92,seat-.1,arm,...fabric)
   for(let i=1;i<count;i++)line(c,fabric[2],k*.034,project(.08+i*span,.84,seat+.13),project(.08+i*span,.84,high))
   if(look.detail===2){solid(.12,.59,.29,.82,seat+.06,seat+.13,wood[0],wood[1],wood[2]);solid(.73,.59,.89,.82,seat+.06,seat+.13,fabric[0],fabric[1],fabric[2])}
  }
 }else if(kind==='chair'||kind==='bench'){
  const bench=kind==='bench',padded=shape==='padded-chair'||shape==='pad-bench',tubular=shape==='tubular-chair'||shape==='steel-bench',frame=tubular?metal:wood
  if(tubular){for(const x of [.10,.85]){for(const y of [.13,.84])solid(x,y,x+.05,y+.05,0,.40,...metal);line(c,metal[0],k*.055,project(x,.13,.14),project(x,.84,.14))}}
  else if(bench){for(const x of [.08,.83])solid(x,.13,x+.10,.86,0,.39,...frame)}
  else for(const x of [.08,.83])for(const y of [.10,.84])solid(x,y,x+.08,y+.07,0,.39,...frame)
  if(shape==='wood-slat'){for(let i=0;i<4;i++)solid(.025,.06+i*.225,.975,.22+i*.225,.36,.47,...wood)}
  else solid(.02,.04,.98,.96,.35,.47,...frame)
  if(padded)solid(.055,.07,.945,.93,.46,.55,...cloth)
  if(!bench){
   if(shape==='ladder-chair'){
    for(const x of [.04,.88])solid(x,.84,x+.08,.95,.40,high,...wood)
    for(const z of [.60,.75])solid(.11,.85,.89,.92,z,z+.07,...wood)
   }else if(tubular){for(const x of [.10,.85])solid(x,.86,x+.05,.91,.43,high-.02,...metal);solid(.12,.82,.88,.93,.64,high-.02,...cloth)}
   else {solid(.02,.82,.98,.98,.44,high,...cloth);for(const x of [.025,.91])solid(x,.08,x+.06,.85,.44,.64,...cloth)}
  }else if(shape==='steel-bench'){for(const z of [.19,.31])line(c,metal[0],k*.04,project(.06,.10,z),project(.94,.10,z))}
 }else if(kind==='shower'){
  solid(0,0,1,1,0,.13,'#c7d0bc','#7c9a92','#54726d')
  mark(.09,.09,.91,.91,.14,'#adc4ba');mark(.43,.43,.57,.57,.145,'#547773')
  for(const x of [.02,.98]){line(c,'#536e6c',k*.075,project(x,.96,.13),project(x,.96,high));line(c,'#c5d3c7',k*.045,project(x,.96,high),project(x,.10,high))}
  line(c,'#798f87',k*.065,project(.5,.96,.4),project(.5,.96,high-.1));line(c,'#abbeb3',k*.065,project(.5,.96,high-.1),project(.5,.58,high-.1));solid(.43,.52,.57,.68,high-.16,high-.1,...metal)
  const sideX=rightShown?.98:.02;rect(c,shape==='framed-shower'?'#a0beb067':'#8eaea85b',[project(sideX,.13,.13),project(sideX,.96,.13),project(sideX,.96,high),project(sideX,.13,high)],'#6a8a82',shape==='framed-shower'?k*.07:k*.035)
  if(shape==='framed-shower')for(const y of [.18,.92])line(c,metal[1],k*.055,project(sideX,y,.13),project(sideX,y,high))
 }else if(kind==='sink'||kind==='dryer'){
  if(kind==='dryer'){
   solid(.04,.04,.96,.96,0,high-.08,...metal);solid(0,0,1,1,high-.09,high,'#d1d9c4','#9dbab3','#76928b')
   if(shape==='top-loader'){
    mark(.12,.12,.88,.70,high+.012,'#526d6d');mark(.16,.15,.84,.66,high+.016,'#b3c8b8');mark(.42,.13,.60,.18,high+.019,'#607b73')
    solid(.04,.77,.96,.98,high,high+.10,...metal);mark(.17,.82,.46,.92,high+.102,sea);mark(.70,.81,.83,.94,high+.102,charcoal)
   }else if(shape==='rectangular-loader'){
    face(.13,.17,.87,.69,charcoal);face(.18,.21,.82,.65,'#9caea5');face(.23,.26,.77,.59,'#35545b');face(.58,.42,.72,.47,pale)
    face(.12,.80,.44,.90,'#35545b');face(.67,.80,.87,.90,sea)
   }else{
    const [x,y]=project(.5,side,.44);for(const [col,rad] of [[charcoal,.33],['#99b3ae',.28],['#304d54',.255]] as const){c.fillStyle=col;c.beginPath();c.ellipse(x,y,k*rad*.72,k*rad,0,0,7);c.fill()}
    face(.16,.85,.39,.91,sea);face(.54,.85,.85,.91,charcoal)
   }
  }else{
   if(shape==='pedestal-sink'){
    solid(.31,.34,.69,.68,0,high-.13,'#c7d0bc','#a2b5ab','#718d82');solid(.05,.07,.95,.93,high-.22,high-.08,'#b9ccc0','#8eaaa2','#64837a')
   }else if(shape==='utility-sink'){
    for(const x of [.08,.85])for(const y of [.10,.85])solid(x,y,x+.06,y+.06,0,high-.20,...metal)
    solid(.04,.04,.96,.96,high-.26,high-.08,...metal);solid(.06,.88,.94,.98,high-.05,high+.12,...metal)
   }else{
    solid(.06,.08,.94,.92,0,high-.14,...wood);face(.10,.12,.48,high-.17,wood[0]);face(.52,.12,.90,high-.17,wood[0]);face(.40,.40,.46,.47,pale);face(.54,.40,.60,.47,pale)
   }
   solid(0,0,1,1,high-.11,high,'#d1d9c4','#9dbab3','#76928b')
   mark(.1,.12,.9,.86,high+.01,'#637e7e');mark(.16,.17,.84,.79,high+.02,state?.water===0?'#49625f':'#478d98')
   solid(.42,.75,.53,.85,high,high+.26,...metal);solid(.42,.45,.53,.85,high+.21,high+.26,...metal)
  }
 }else if(kind==='board'||kind==='map'||kind==='notice'||kind==='partition'){
  const h=state?.open?.24:high
  solid(.02,.2,.08,.8,0,h,...wood);solid(.92,.2,.98,.8,0,h,...wood)
  solid(0,0,1,1,Math.min(.5,h*.4),h,...wood)
  face(.06,h*.43,.94,h*.94,kind==='partition'?'#86b4a9':'#355956')
  if(kind!=='partition'){
   for(let i=0;i<3;i++){
    const x=.11+i*.276,z=h*(i%2?.48:.6)
    face(x,z,x+.205,z+h*.26,i===1?honey:pale)
    face(x+.03,z+h*.2,x+.18,z+h*.217,'#6e786f')
   }
  }
 }else if(kitchenStove(f,v)){
  // Enamel cooker and matching preparation counter share the existing
  // furniture footprint. Ring geometry follows its actual isometric axes.
  const on=stoveTicks(w,v.id)>0
  if(shape==='cooker-frame'){for(const x of [.07,.88])for(const y of [.08,.84])solid(x,y,x+.055,y+.055,0,high-.14,...metal);solid(.02,.02,.57,.98,.15,high-.12,'#8c9690','#4b625e','#364946');solid(.60,.09,.96,.91,.23,.28,...metal)}
  else solid(.02,.02,.98,.98,.07,high-.12,'#8c9690','#4b625e','#364946')
  solid(.03,.02,.56,.98,high-.12,high,'#c2c8b3','#88988d','#546e68')
  solid(.58,0,.98,1,high-.1,high,...wood)
  for(const x of [.18,.42]){
   const ring=(r:number,col:string)=>{const points=Array.from({length:24},(_,i)=>{const t=i*Math.PI/12;return project(x+Math.cos(t)*r, .48+Math.sin(t)*r*1.8,high+.012)});rect(c,col,points)}
   ring(.105,'#243a3a');ring(.082,on?'#b56840':'#839189');ring(.064,'#263b3b');ring(.037,on?'#efac65':'#657570')
  }
  face(.07,.19,.51,.57,'#30433f');face(.096,.22,.48,.54,on?'#9f553c':'#3d514c');face(.12,.26,.455,.49,on?'#d68a50':'#1f3738')
  face(.15,.59,.42,.625,'#d7c3a1');face(.07,.67,.51,.75,'#526d66')
  for(const x of [.13,.28,.44])face(x,.692,x+.055,.735,on?'#e1b37b':'#303f3c')
  if(shape!=='cooker-frame'){face(.62,.13,.95,.63,wood[1]);face(.72,.52,.88,.555,'#dcc9a5')}
  if(!empty){mark(.64,.18,.84,.62,high+.012,pale);solid(.85,.48,.94,.75,high,high+.10,...metal)}
 }else if(kind==='table'&&state?.tableTipped===true){
  // The actual tabletop lies at the floor; existing supports point upward.
  // Same authored footprint/height and native wood/metal tones, no contents.
  solid(0,0,1,1,0,.15,wood[1],wood[2],wood[2])
  solid(.035,.035,.965,.965,.14,.155,wood[0],wood[1],wood[2])
  if(shape==='pedestal'){
   solid(.40,.37,.60,.63,.15,high-.06,...metal);solid(.14,.13,.86,.87,high-.09,high,...metal)
  }else if(shape==='trestle'){
   solid(.18,.44,.82,.54,high-.29,high-.24,...wood)
   for(const x of [.10,.83]){for(const y of [.15,.78])solid(x,y,x+.07,y+.07,.15,high-.04,...wood);line(c,wood[1],k*.065,project(x,.17,high-.12),project(x,.80,.15));solid(x,.10,x+.07,.90,high-.09,high-.04,...wood)}
  }else for(const i of [.04,.9])for(const j of [.02,.87])solid(i,j,i+.065,j+.1,.15,high,...wood)
 }else if(['table','desk','workbench','duty','till','log','tray','maintenance','trolley','radio','light'].includes(kind)){
  const cart=['maintenance','trolley'].includes(kind)
  const base=kind==='radio'?.77:kind==='light'?.45:high
  if(shape==='pedestal'||shape==='pedestal-desk'){
   if(shape==='pedestal-desk'){solid(.04,.07,.32,.94,0,base-.13,...wood);for(const z of [.19,.37,.55])face(.08,z,.28,z+.10,wood[0]);for(const y of [.05,.88])solid(.90,y,.96,y+.06,0,base-.13,...metal)}
   else {solid(.40,.37,.60,.63,.06,base-.12,...metal);solid(.14,.13,.86,.87,0,.09,...metal)}
  }else if(shape==='trestle'||shape==='steel-workbench'||shape==='timber-workbench'){
   const material=shape==='steel-workbench'?metal:wood
   for(const x of [.10,.83]){solid(x,.10,x+.07,.90,.04,.09,...material);for(const y of [.15,.78])solid(x,y,x+.07,y+.07,.09,base-.12,...material);line(c,material[1],k*.065,project(x,.17,.12),project(x,.80,base-.15))}
   solid(.18,.44,.82,.54,.24,.29,...material)
  }else{for(const i of [.04,.9])for(const j of [.02,.87]){if(cart)solid(i-.03,j,i+.11,j+.11,0,.11,charcoal,'#1b2f33','#101e26');solid(i,j,i+.065,j+.1,cart?.11:0,base-.12,...(shape==='four-leg'?wood:metal))}}
  if(shape==='drawer-desk'){solid(.05,.08,.39,.95,.07,base-.12,...wood);for(const z of [.18,.38,.56]){face(.09,z,.35,z+.14,wood[0]);face(.16,z+.08,.27,z+.105,pale)}}
  if(shape==='shelf-workbench')solid(.065,.08,.935,.92,.17,.23,...metal)
  if(cart)solid(0,0,1,1,.24,.31,...metal)
  if(kind==='duty'||kind==='till')solid(.015,.05,.985,.95,0,base-.15,...wood)
  const tone=cart||med?metal:wood
  solid(0,0,1,1,base-.15,base,tone[0],tone[1],tone[2])
  if(kind==='radio'){
   solid(.08,.14,.77,.82,base,base+.43,'#5d7870','#293c3d',charcoal)
   face(.15,base+.23,.53,base+.34,sea,frontShown?.14:.82)
   line(c,'#b8bfb4',k*.055,project(.7,.5,base),project(.7,.5,base+1.12))
  }else if(kind==='light'){
   solid(.35,.34,.65,.66,base,high-.38,...metal)
   solid(.05,.12,.95,.93,high-.38,high,'#fcdfa7','#dc955c','#ad7445')
  }else if(v.binding==='service'&&!empty){
   solid(.09,.09,.91,.91,base,base+.54,'#828958','#625e40','#413f2e')
   mark(.31,.35,.7,.65,base+.55,honey)
  }else if(med&&!empty){
   mark(.08,.13,.92,.84,base+.02,'#dce4d5')
   mark(.39,.15,.61,.8,base+.025,red);mark(.21,.35,.79,.60,base+.03,red)
  }else if(v.semantic==='linen'&&kind==='table'&&!empty){
   for(const [a,d,hue] of [[.12,.12,'#c7c9b5'],[.58,.18,'#90aaa1'],[.22,.58,'#adad90']] as const){
    for(let j=0;j<3;j++)solid(a,d,a+.25,d+.27,base+j*.035,base+(j+1)*.035,hue,'#748c83','#627b71')
   }
  }else if(v.semantic==='produce-display'&&kind==='table'&&!empty){
   for(const [a,d,hue] of [[.075,.08,'#a5a36a'],[.55,.08,'#be8861'],[.075,.58,'#94a57b'],[.55,.58,'#baaa75']] as const){
    solid(a,d,a+.34,d+.32,base,base+.05,...wood)
    for(let i=0;i<3;i++)for(let j=0;j<2;j++){const x=a+.035+i*.09,y=d+.035+j*.13;solid(x,y,x+.075,y+.10,base+.05,base+.125,hue,'#7f805c','#5d7257')}
   }
  }else if(v.semantic==='display'&&kind==='table'&&!empty){
   for(const [a,d,hue] of [[.08,.10,'#b69868'],[.53,.08,'#819993'],[.12,.58,'#c4b687']] as const){
    solid(a,d,a+.32,d+.32,base,base+.12,hue,'#827559','#645b49');mark(a+.035,d+.04,a+.285,d+.09,base+.121,'#e2d3ac')
   }
  }else if(v.semantic==='service-counter'&&kind==='till'&&!empty){
   for(const a of [.08,.44,.72])solid(a,.18,a+.19,.76,base,base+.16,'#baa37c','#8c7958','#665945')
   face(.12,base+.06,.28,base+.12,'#e2d8ae')
  }else if(!empty){
   if(look.detail===1&&(kind==='table'||kind==='desk')){solid(.12,.12,.42,.56,base,base+.045,wood[0],wood[1],wood[2]);mark(.15,.17,.39,.52,base+.047,'#e0d0aa');solid(.60,.15,.77,.34,base,base+.10,'#d1ccb2','#9a9c87','#65766b');mark(.64,.19,.73,.30,base+.102,'#4b6967')}
   else if(look.detail===2&&(kind==='table'||kind==='desk'||kind==='workbench')){mark(.11,.15,.62,.60,base+.01,'#738c80');solid(.20,.23,.47,.49,base+.01,base+.045,'#d2c39e','#877d61','#655c48');solid(.73,.44,.84,.57,base,base+.09,...metal)}
   else {mark(.14,.14,.58,.82,base+.02,'#e1cd9b');mark(.19,.62,.49,.69,base+.04,'#735849');solid(.7,.42,.83,.68,base,base+.14,...metal)}
  }
 }else if(kind==='cold'||kind==='pharmacy'){
  const medFridge=kind==='pharmacy'
  // Only the real ordinary opaque fridge/medical cabinet lid. This is
  // native presentation of the existing authoritative state, not a new
  // obstacle, item reveal, lock or cold-power rule. Retain the old closed
  // raster and separate glass-display/campaign appliance.
  const hinged=!v.binding&&v.semantic!=='cold-display',opened=hinged&&state?.open===true
  const seam=shape==='lower-freezer'?.34:.65,whole=medFridge||shape==='single-fridge'
  const lo=whole||shape!=='lower-freezer'?.13:high*(seam+.045),hi=whole||shape==='lower-freezer'?high-.10:high*(seam-.025)
  const reach=opened?Math.min(.52,span*.86*.86):0
  // Hinge and leaf stay in the authored front approach: actual horizontal
  // width is preserved, travel bounded to .52m, never an oversized swing.
  const paintLeaf=()=>{
   const length=span*.86,along=Math.sqrt(Math.max(0,length*length-reach*reach))/span
   const door=(x:number,z:number)=>project(.07+along*x,.015-reach/thick*x,z)
   const leaf=medFridge?'#668985':'#9aada3'
   rect(c,leaf,[door(0,lo),door(1,lo),door(1,hi),door(0,hi)],metal[2],Math.max(.5,k*.022))
   rect(c,metal[0],[door(.06,lo+.045),door(.88,lo+.045),door(.88,hi-.055),door(.06,hi-.055)])
   // Simple inner seal and fixed handle; no stock or item-specific imagery.
   rect(c,medFridge?'#547773':'#80958d',[door(.12,lo+.09),door(.82,lo+.09),door(.82,hi-.095),door(.12,hi-.095)])
   line(c,metal[2],Math.max(.65,k*.030),door(1,lo),door(1,hi))
   const centreZ=(lo+hi)*.5
   line(c,pale,Math.max(.65,k*.045),door(.90,centreZ-.12),door(.90,centreZ+.13))
   if(medFridge){rect(c,'#dbe9c8',[door(.47,centreZ-.16),door(.57,centreZ-.16),door(.57,centreZ+.16),door(.47,centreZ+.16)]);rect(c,'#dbe9c8',[door(.34,centreZ-.045),door(.70,centreZ-.045),door(.70,centreZ+.055),door(.34,centreZ+.055)])}
  }
  if(opened&&!frontShown)paintLeaf()
  solid(0,0,1,1,0,high,...metal);face(.05,.13,.95,high-.1,medFridge?'#537c7b':'#9aada3')
  if(!opened||!frontShown){
   if(shape==='single-fridge'){face(.07,high*.22,.93,high*.84,metal[0]);face(.75,high*.46,.82,high*.67,pale);face(.1,high*.15,.90,high*.19,metal[1])}
   else {const seam=shape==='lower-freezer'?.34:.65;face(.06,high*seam,.94,high*(seam+.035),'#3b5755');face(.77,high*Math.max(.15,seam-.22),.83,high*(seam-.06),pale);face(.77,high*(seam+.09),.83,high*Math.min(.91,seam+.24),pale)}
  }else{
   // True front cavity only; a rear camera cannot see through the body.
   // Preserve the actual separate freezer face. Interior shading uses only
   // the existing coarse known-empty flag, not contents, counts or item IDs.
   if(!whole){face(.06,high*seam,.94,high*(seam+.035),'#3b5755',0)
    if(shape==='lower-freezer')face(.77,high*Math.max(.15,seam-.22),.83,high*(seam-.06),pale,0)
    else face(.77,high*(seam+.09),.83,high*Math.min(.91,seam+.24),pale,0)}
   face(.075,lo,.925,hi,'#354e4a',0);face(.14,lo+.045,.86,hi-.055,empty?'#738981':'#536b66',0)
   for(let j=1;j<=3;j++){const z=lo+(hi-lo)*j/4;face(.13,z-.035,.87,z+.015,'#9bafa3',0);face(.14,z+.015,.86,z+.035,'#475f5a',0)}
  }
  for(let i=0;i<3;i++)face(.15+i*.23,.08,.28+i*.23,.13,'#354e4a')
  if(v.semantic==='cold-display'){
   face(.08,.19,.92,high-.17,'#35585d');for(let i=0;i<3;i++){const z=.30+i*.42;face(.10,z,.90,z+.04,'#92b9b0');if(!empty)for(let j=0;j<3;j++)face(.15+j*.22,z+.08,.29+j*.22,z+.23,['#c9c6a2','#a6b198','#d5a273'][(i+j)%3])}
   if(shape!=='glass-single')face(.47,.19,.53,high-.17,'#a5c5ba');face(.87,.67,.92,.91,'#d1d9c4')
  }
  if(state?.coldPower){
   const power=state.coldPower
   solid(.08,.10,.67,.76,high,high+.24,'#a18e64','#6d674b','#4a5146')
   solid(.23,.22,.51,.55,high+.24,high+.275,'#51645a','#354540','#293b37')
   face(.13,high+.08,.28,high+.17,power.on?'#a9dd9e':power.wh?'#d8b36c':'#945b4b')
   face(.12,high*.80,.26,high*.88,power.on?'#b2d8ac':'#586761')
  }
  if(medFridge&&!opened){face(.12,.25,.68,high*.59,'#36545a');for(let i=0;i<3;i++){const z=.34+i*.27;face(.14,z,.65,z+.04,'#8baea5');if(!empty)face(.17,z+.06,.37,z+.18,i%2?'#c9d6c1':'#cfa986')};face(.34,high*.73,.52,high*.89,'#dbe9c8');face(.26,high*.79,.61,high*.83,'#dbe9c8')}
  if(opened&&frontShown)paintLeaf()
  if(tools.profile&&hinged){performance.mark('rotline.coldDoor',{detail:{fixture:v.id,kind,shape,frontShown,open:!!opened,reach,empty:!!empty,tick:w.t}});if(performance.getEntriesByName('rotline.coldDoor').length>3000)performance.clearMarks('rotline.coldDoor')}
 }else if(kind==='basket'||kind==='pallet'||kind==='pack'){
  if(kind==='pallet'){for(let i=0;i<3;i++)solid(.07+i*.31,.04,.19+i*.31,.96,0,.13,...wood);for(let i=0;i<4;i++)solid(.01,.04+i*.24,.99,.22+i*.24,.13,.20,...wood);if(!empty){solid(.1,.12,.49,.59,.20,high,...wood);solid(.53,.19,.91,.86,.20,high-.08,'#a7a48a','#726b52','#514b3c');mark(.25,.2,.34,.48,high+.001,pale)}}
  else if(kind==='basket'){solid(0,0,1,1,0,.12,...wood);for(const x of [.0,.94])solid(x,0,x+.06,1,.12,high,...wood);for(const y of [0,.94])solid(.06,y,.94,y+.06,.12,high,...wood);for(let i=0;i<3;i++)face(.08,.14+i*.11,.92,.19+i*.11,'#ba9b6b');if(!empty){solid(.18,.22,.46,.74,.12,high-.10,'#b6b09b','#776e57','#5b5542');solid(.51,.28,.8,.69,.12,high-.14,...metal)}}
  else{solid(.04,.04,.96,.96,0,high,...cloth);for(let i=0;i<2;i++)mark(.20+i*.52,.06,.27+i*.52,.94,high+.003,'#b8ab80');line(c,'#3d4c43',k*.055,project(.42,.05,high*.7),project(.61,.05,high*.7))}
 }else{
  const open=state?.open||kind==='shelf'||kind==='parts' 
  const steel=med||['locker','lockbox','fuse','cold'].includes(kind)||shape==='metal-rack'
  if(shape==='small-open'){for(const x of [.06,.88])for(const y of [.06,.88])solid(x,y,x+.06,y+.06,0,high-.06,...wood);solid(0,0,1,1,high-.08,high,...wood);solid(.08,.08,.92,.92,.22,.27,...wood)}
  else if(shape==='mixed-rack'||shape==='metal-rack'){const tone=steel?metal:wood;for(const x of [0,.92])solid(x,.03,x+.08,.97,0,high,...tone);solid(.08,.02,.92,.98,high-.06,high,...tone)}
  else if(steel)solid(0,0,1,1,0,high,...metal)
  else solid(0,0,1,1,0,high,...wood)
  if(open){
   face(.09,.1,.91,high-.12,'#243838')
   const shelves=shape==='metal-rack'?Math.max(1,Math.floor(high/.51)):shape==='mixed-rack'?Math.max(1,Math.floor(high/.61)):Math.max(1,Math.floor(high/.48))
   for(let j=0;j<shelves;j++){
    const z=.11+j*(high-.22)/shelves
    face(.07,z,.93,z+.055,'#b8b8a1')
    if(!empty){
     face(.12,z+.06,.4,z+.23,'#bc885b')
     face(.48,z+.06,.73,z+.19,j%2?'#8faaa5':'#e0ca8c')
    }
   }
   if(state?.open)solid(-.05,-.36,.06,.02,.1,high-.07,...metal)
  }else if(high>.8){
   face(.06,.12,.94,high-.09,steel?'#75938f':'#9e714c')
   face(.76,high*.42,.85,high*.64,pale)
   if(kind==='lockbox'){
    face(.12,.25,.68,high-.2,charcoal);face(.25,.55,.49,.79,honey)
   }else if(med){
    face(.38,high*.5,.53,high*.82,'#eaffe6')
    face(.16,high*.62,.75,high*.7,'#eaffe6')
   }else if(kind==='locker')for(let i=0;i<3;i++)face(.23,high-.24-i*.1,.74,high-.2-i*.1,charcoal)
   else face(.05,high*.7,.95,high*.735,charcoal)
  }else mark(.37,0,.52,1,high+.01,'#e3bf7d')
  if(v.binding==='case'&&!empty){
   solid(.12,.12,.88,.88,high,high+.26,'#cdf1dc','#53a298','#297876')
   mark(.42,.13,.58,.87,high+.27,'#c95841')
   mark(.27,.42,.73,.58,high+.28,'#c95841')
  }
 }
 if(lamp||state?.lit||data.action==='power'&&f.id===w.sites[0].plan&&w.lamps){
  const [x,y]=project(.76,.2,high+.16)
  const lit=lamp?w.charge>0&&w.fridge&&w.radio:w.charge>0||state?.lit
  glow(x,y,k*(lit?3.8:1.55),lit?'#97ffbd82':'#ffd26f68')
  c.fillStyle=lit?'#a6ffc3':'#ffc268'
  c.beginPath();c.arc(x,y,k*.125,0,7);c.fill()
 }
 if((v.binding&&v.binding!=='bed'&&!empty)||highlight){
  const [x,y]=project(.5,0,high+.64)
  const hue=highlight?'#92ffe1':v.binding==='case'?'#9dfbea':'#ffc46c'
  rect(c,hue,[[x-5,y-3],[x+5,y-3],[x,y+4]],'#203433',1)
  if(highlight){
   const h=state?.open&&kind==='partition'?.24:high
   rect(c,'#99fcd530',pts(0,0,1,1,h+.02),hue,1.8)
   const [u,vv]=xy(v.stand.x,v.stand.y)
   c.strokeStyle=hue;c.lineWidth=1.4
   c.beginPath();c.ellipse(u,vv,k*.36,k*.19,0,0,7);c.stroke()
  }
 }
 if(tools.profile&&kind==='table'){performance.mark('rotline.tableTip',{detail:{fixture:v.id,shape,tipped:state?.tableTipped===true,tick:w.t}});if(performance.getEntriesByName('rotline.tableTip').length>3000)performance.clearMarks('rotline.tableTip')}
 c.restore();return hidden
}

type FloorMark={x:number,y:number,w:number,d:number,colour:string}
const floorMarks=new WeakMap<Zone,FloorMark[]>()
/** Low-contrast native floor marks stay clipped to the actual room. They
 * never advertise a fake pickup, an extra collider or a fabricated room. */
function roomMarks(z:Zone,region=z.bounds){
 const prior=floorMarks.get(z);if(prior)return prior
 const b=region,w=b.right-b.left,d=b.top-b.bottom,r=stream('rotline-room-detail','floor',z.id),marks:FloorMark[]=[]
 const add=(x:number,y:number,w:number,d:number,colour:string)=>marks.push({x,y,w,d,colour})
 if(w>2&&d>2){
  if(z.kind!=='hall'&&z.floor==='home'&&['living','dining','bedroom','break','shelter'].includes(z.openKind??z.kind)){
   const ww=Math.min(w*.37,2),dd=Math.min(d*.45,2.4),x=b.left+(w-ww)*.5,y=b.bottom+(d-dd)*.45
   add(x,y,ww,dd,'#6d6f5570');add(x+.10,y+.10,ww-.20,dd-.20,'#b4a57b55');for(let n=0;n<3;n++)add(x+.14,y+.25+n*(dd-.5)/3,ww-.28,.05,'#685b4b55')
  }else if(z.floor==='medical'){
   add(b.left+.12,b.bottom+.12,w-.24,.12,'#cee5cc88');add(b.left+.12,b.top-.24,w-.24,.10,'#70968c77')
  }else if(z.floor==='service'){
   for(let n=0;n<Math.min(5,Math.floor(w));n++)add(b.left+.24+n*.28,b.bottom+.18,.17,.07,'#bfb18388')
  }else if(z.floor==='office'||z.floor==='public'){
   add(b.left+.12,b.bottom+.12,w-.24,.08,'#d7c6a755')
  }
  const amount=Math.min(9,Math.ceil(w*d/20));for(let n=0;n<amount;n++){const x=b.left+.25+r()*(w-.5),y=b.bottom+.25+r()*(d-.5),ww=.1+r()*.44,dd=.05+r()*.16;add(x,y,ww,dd,z.floor==='medical'||z.floor==='wet'?'#415d5740':'#3e48423b')}
 }
 floorMarks.set(z,marks);return marks
}
const activityMemo=new WeakMap<Interior,FloorMark[]>()
function activityMarks(f:Interior,hall:Zone){
 const prior=activityMemo.get(f);if(prior)return prior
 const marks:FloorMark[]=[],objects=f.fixtures.filter(v=>v.room===hall.id),area=hall.openKind==='groceries'?hall.bounds:f.openBounds??hall.bounds
 const group=(members:Fixture[],color:string,trim:string,pad:number,cap=4.5)=>{
  if(!members.length)return
  const l=Math.min(...members.map(v=>v.bounds.left)),r=Math.max(...members.map(v=>v.bounds.right)),bottom=Math.min(...members.map(v=>v.bounds.bottom)),top=Math.max(...members.map(v=>v.bounds.top))
  const x=Math.max(area.left+.05,l-pad),y=Math.max(area.bottom+.05,bottom-pad),w=Math.min(cap,area.right-x-.05,r+pad-x),d=Math.min(cap,area.top-y-.05,top+pad-y)
  if(w<.48||d<.48)return
  marks.push({x,y,w,d,colour:color},{x:x+.07,y:y+.07,w:w-.14,d:d-.14,colour:trim})
 }
 if(hall.openKind==='living'){
  const sofa=objects.find(v=>v.kind==='couch'),table=objects.find(v=>v.kind==='table')
  if(sofa&&table&&distance(centre(sofa.bounds),centre(table.bounds))<3.5)group([sofa,table],'#63715b9c','#b8ab7959',.35)
 }else if(hall.openKind==='wash'){
  group(objects.filter(v=>v.kind==='dryer'),'#476e7248','#b2c6bb32',.48,5.5)
  for(const v of objects.filter(v=>v.semantic==='linen'&&v.kind==='table'))group([v],'#5e7a7250','#a4b8a12c',.48)
 }else if(hall.openKind==='groceries'){
  for(const v of objects.filter(v=>v.kind==='till'||v.semantic==='display'||v.semantic==='produce-display'))group([v],'#82734a55','#ddd2ae31',.60)
  const shelves=objects.filter(v=>v.kind==='shelf');if(shelves.length>1)group(shelves,'#67776a4d','#c9c8ab22',.35,6)
 }else if(hall.openKind==='garage'||hall.openKind==='workshop')for(const v of objects.filter(v=>v.kind==='workbench'))group([v],'#c0a7606d','#465d5540',.42)
 activityMemo.set(f,marks);return marks
}
/** Finish-specific seams and staggered native boards. Bounded line counts
 * even in oversized imported buildings. A finish is cached per real zone. */
function floorSeams(c:CanvasRenderingContext2D,f:Finish,b:Zone['bounds'],loc:(x:number,y:number)=>number[]){
 const wide=b.right-b.left,deep=b.top-b.bottom,step=Math.max(f.step,deep/85),cross=Math.max(f.pattern==='plank'?2.4:f.step,wide/85)
 const colour=f.seam+(f.pattern==='concrete'?'40':'58')
 for(let y=b.bottom;y<b.top;y+=step)line(c,colour,1,loc(b.left,y),loc(b.right,y))
 if(f.pattern==='plank'){
  // Finite staggered board joints, not a full grid crossing every plank.
  let count=0
  for(let row=0,y=b.bottom;y<b.top&&count<80;row++,y+=step){
   const start=b.left+cross*(row%3)/3
   for(let x=start;x<b.right&&count<80;x+=cross){line(c,colour,1,loc(x,y),loc(x,Math.min(y+step,b.top)));count++}
  }
 }else for(let x=b.left;x<b.right;x+=cross)line(c,colour,1,loc(x,b.bottom),loc(x,b.top))
 if(f.pattern==='tile'&&wide>2&&deep>2){
  const cap=Math.min(6,Math.floor(wide/cross),Math.floor(deep/step))
  for(let i=0;i<cap;i++){
   const x=b.left+cross*(i+1),y=b.bottom+step*((i*3+1)%cap)
   if(x+cross<b.right&&y+step<b.top)rect(c,f.pale+'14',[loc(x,y),loc(x+cross,y),loc(x+cross,y+step),loc(x,y+step)])
  }
 }
}
export function paintRooms(w:World,id:string,plan:Plan,f:Interior,tools:DistrictTools,queueWall:(p:Plan,e:Partition)=>void){
 const {xy,k,c,queue,label}=tools,p=w.players[id],s=sceneOf(w)!
 const visible=(to:Position,skip='')=>traversable(s,w,p,to,'vision',skip)
 const project=(v:XY,h=0)=>xy(v.x,v.y,h)
 const loc=(x:number,y:number)=>project(unproject(f.frame,{x,y}))
 const current=zoneAt(f,p)
 const shown=observedRooms(w,f,current,visible),memory=f.architecture===10?tools.roomMemory:undefined
 const known=memory?.observe(w,s,id,plan,f,shown)
 const wallVisibility=known?(e:Partition)=>partitionVisibility(f,e,shown,known):()=> 'visible' as const
 const other=f.architecture?f.zones:f.zones.slice(1)
 // Floors never extend over a courtyard, irrespective of how a wing was divided.
 c.save()
 outlinePath(c,plan.shape,xy);c.clip('evenodd')
 // An unseen closed area is a single opaque unknown shell, never a set
 // of private room polygons over the street. Current native floor art
 // stays exact; memorized areas contain only muted static plan geometry.
 if(known&&f.zones.some(z=>!shown.has(z.id))){outlinePath(c,plan.shape,xy);c.fillStyle='#19282c';c.fill('evenodd')}
 const hall=f.zones[0]
 if(!f.architecture&&!shown.has(hall.id)){
  outlinePath(c,plan.shape,xy);c.fillStyle='#182a30b0';c.fill('evenodd')
 }else if(!f.architecture&&hall.openKind){
  // Common floor is a real room surface throughout the residual shell.
  // Private rooms paint over it below; no fake yellow corridor stripes.
  const finish=roomFinish(hall),b=hall.bounds
  outlinePath(c,plan.shape,xy);c.fillStyle=finish.floor;c.fill('evenodd')
  floorSeams(c,finish,b,loc)
  for(const m of roomMarks(hall,f.openBounds??hall.bounds))rect(c,m.colour,[loc(m.x,m.y),loc(m.x+m.w,m.y),loc(m.x+m.w,m.y+m.d),loc(m.x,m.y+m.d)])
  for(const m of activityMarks(f,hall))rect(c,m.colour,[loc(m.x,m.y),loc(m.x+m.w,m.y),loc(m.x+m.w,m.y+m.d),loc(m.x,m.y+m.d)])
 }
 const spine=f.spine
 if(!f.architecture&&spine&&shown.has(f.zones[0].id)&&f.program.passage>1.3){
  for(const distance of [spine.bottom+.21,spine.top-.21]){
   line(c,'#65563f88',k*.11,loc(spine.left,distance),loc(spine.right,distance))
   line(c,f.program.kind==='hospital'?'#e7e2bb':'#c6af78',k*.055,loc(spine.left,distance),loc(spine.right,distance))
  }
 }
 for(const z of other){
  const finish=roomFinish(z),{floor:base,seam:dark,pale}=finish,b=z.bounds,seen=shown.has(z.id)||!f.architecture&&z.open&&shown.has(f.zones[0].id)
  if(known&&!seen&&!known.has(z.id))continue
  c.save()
  const poly=corners(b).map(v=>loc(v.x,v.y))
  let floorBounds=b
  if(z.regions?.length){
   // V10 tile union clipped to the original real OSM footprint. Furnishing
   // core never substitutes for the actual contiguous room surface.
   const rs=z.regions;floorBounds={left:Math.min(...rs.map(v=>v.left)),right:Math.max(...rs.map(v=>v.right)),bottom:Math.min(...rs.map(v=>v.bottom)),top:Math.max(...rs.map(v=>v.top))}
   c.beginPath();for(const r of rs){const ring=corners(r).map(v=>loc(v.x,v.y));ring.forEach(([x,y],i)=>{if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.closePath()}c.fillStyle=seen?base:'#243538';c.fill('nonzero');c.clip('nonzero')
  }else if(z.aprons?.length){
   const points=z.aprons.flat();floorBounds={left:Math.min(b.left,...points.map(v=>v[0])),right:Math.max(b.right,...points.map(v=>v[0])),bottom:Math.min(b.bottom,...points.map(v=>v[1])),top:Math.max(b.top,...points.map(v=>v[1]))}
   c.beginPath();for(const ring of [poly,...z.aprons.map(r=>r.map(([x,y])=>loc(x,y)))]){ring.forEach(([x,y],i)=>{if(i)c.lineTo(x,y);else c.moveTo(x,y)});c.closePath()}c.fillStyle=seen?base:'#243538';c.fill('nonzero');c.clip('nonzero')
  }else{rect(c,seen?base:'#243538',poly,'#1c3238',1);c.clip()}
  if(seen){
   floorSeams(c,finish,floorBounds,loc)
   for(const m of roomMarks(z))rect(c,m.colour,[loc(m.x,m.y),loc(m.x+m.w,m.y),loc(m.x+m.w,m.y+m.d),loc(m.x,m.y+m.d)])
   if(!z.aprons?.length&&!z.regions?.length)for(let i=0;i<4;i++)line(c,i%2?dark+'40':pale+'66',k*.15,poly[i],poly[(i+1)%4])
  }else{
   if(!z.aprons?.length&&!z.regions?.length)for(let i=0;i<4;i++)line(c,'#8ba69f29',1,poly[i],poly[(i+1)%4])
  }
  c.restore()
 }
 for(const e of f.walls){
  if(e.facadeJamb)continue
  const state=wallVisibility(e)
  if(state==='remembered')line(c,'#81918799',Math.max(1,k*.09),project(e.a),project(e.b))
  else if(state==='visible'&&(e.kind==='inside'||e.kind==='glass'))line(c,'#18292746',k*.16,project(e.a),project(e.b))
 }
 c.restore()
 for(const e of f.walls){
  if(e.facadeJamb||wallVisibility(e)!=='visible')continue
  const q=pointOf(e)
  queueWall(plan,e)
  if((e.kind==='door'||e.kind==='arch')&&distance(q,p)<8.6){
   const inside=current.id===e.room
   const z=f.zones.find(z=>z.id===e.room)
   if(z&&visible({...q,level:f.level},e.id)&&(!inside||!isOpen(w,e))&&(tools.highlight||distance(q,p)<4)){
    const [x,y]=project(q,1.42)
    queue(q,()=>label(x,y,(e.key&&!w.geo?.changes[e.id]?.unlocked?'▣  ':'')+z.label,inside?'#c3d6c9':'#ffce87'))
   }
  }
 }
 for(const v of f.fixtures){
  if(w.geo?.changes[v.id]?.broken)continue
  if(!shown.has(v.room)&&!visible(v.face,v.id))continue
  const canSee=visible(v.centre,v.id)||visible(v.face,v.id)
  if(!canSee)continue
  const highlight=!!tools.highlight&&distance(p,v.face)<=1.4&&traversable(s,w,p,v.face,'hand',v.id)||p.job?.subject===v.id
  const [x,y]=project(v.centre)
  if(x<-4*k||x>c.canvas.width+4*k||y<-2*k||y>c.canvas.height+k*5)continue
  const resting=v.kind==='cot'?tools.cotSleepers?.get(v.id):undefined
  if(resting)tools.queuedCots?.add(resting.key)
  queue(v.centre,()=>{
   const hidden=model(w,v,f,highlight,tools,resting)
   if(resting){
    if(!hidden&&resting.call)label(x,y-k*(palette.cot.height+.9),resting.call+' · сон','#d3cba8')
    if(tools.profile){performance.mark('rotline.authoredCot',{detail:{bed:v.id,actor:resting.key,tick:w.t,hidden}});if(performance.getEntriesByName('rotline.authoredCot').length>3000)performance.clearMarks('rotline.authoredCot')}
   }
   if(v.kind==='steps'&&(tools.highlight||distance(p,v.stand)<4))
    label(x,y-k*3,v.link?.some(next=>(s.plans.get(next)?.level??0)>f.level)?f.level?'↕  Лестница':'↑  Лестница':'↓  Лестница','#b5ffe1')
  })
 }
}
