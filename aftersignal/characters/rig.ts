import {paintNativeCrate,crateHeight,crateHalfWidth} from '../inventory/crate-art.ts'
import {palette,type Look,type Clothing} from './catalog.ts'
import {shapes} from './shapes.ts'
export const directions=['Юг','Юго-восток','Восток','Северо-восток','Север','Северо-запад','Запад','Юго-запад']
export type Pose={turn:number,time:number,step:number,walk:number,crouch:number,hold?:string,crateFilled?:true,aim?:number,action?:number,push?:number,swing?:number,hurt?:number[],limp?:1|2|3,sick?:boolean,down?:boolean,activity?:'parts'|'work'|'office',bike?:true,vehicleSeat?:'driver'|'passenger',vehicleSteer?:-1|0|1,vehicleBelt?:-1|1}
export type Piece={id:string,x:number,y:number,rotation:number,sx:number,sy:number}
type Joint={x:number,y:number}
/** The existing public twelve-zone body and same authoritative 45-point
 * leg threshold used for ordinary walking. Only a coarse left/right bit
 * is needed by native presentation; no new state, speed or damage. */
export function legLimpMask(body:readonly {trauma:number}[]):0|1|2|3{
 if(body.length<12)return 0
 const injured=(i:number)=>Number.isFinite(body[i]?.trauma)&&body[i].trauma>=45
 return ((injured(6)||injured(8)||injured(10)?1:0)|(injured(7)||injured(9)||injured(11)?2:0)) as 0|1|2|3
}
export const vertical=132
export const pivot={x:96,y:164}
const hues=new Map<string,Record<string,string>>()
const shaded=(rgb:string,ratio:number,add=0)=>'#'+rgb.slice(1).match(/../g)!.map(x=>
 Math.max(0,Math.min(255,Math.round(parseInt(x,16)*ratio+add))).toString(16).padStart(2,'0')).join('')

export function dyes(a:Look,worn:Clothing,sick=false){
 const key=[a.skin,a.topColor,a.hairColor,a.pantsColor,worn.coat,worn.shirt,worn.mid,worn.pants,worn.feet,worn.back,sick].join('|')
 if(hues.has(key))return hues.get(key)!
 const jacket=({wear_06:'#b28c43',wear_07:'#4c737c',wear_08:'#715f51',wear_09:'#4c6274',wear_10:'#796d54',clinic_10:'#c6d6c6'} as Record<string,string>)[worn.coat]
 const top=sick?'#8f5043':jacket||(worn.shirt||worn.mid?palette.topColor[a.topColor]:'#827965')
 const leg=worn.coat==='wear_10'?top:worn.pants?palette.pantsColor[a.pantsColor]:'#36373e'
 const groups={top,leg,skin:sick?'#899175':palette.skin[a.skin],hair:palette.hairColor[a.hairColor],
  shoe:worn.feet==='guard_12'?'#51453a':worn.feet==null?'#726c61':'#293335',bag:worn.back==='carry_02'?'#8c6641':'#485e51'}
 const tones:Record<string,string>={...groups,ink:'#182127',leather:'#3d322c',tan:'#ae8056',bright:'#f8e6bf',rim:'#9dadac',cord:'#d6cbaa',
  metallic:'#556467',metal:'#485961',rust:'#883e32',rustH:'#ba6952',cloth:'#b7c8b7',amber:'#e5a749',glass:'#759b9b',
  shade:'#13212d57',danger:'#bc4c38',lip:'#653d32'}
 for(const [k,v] of Object.entries(groups)){
  tones[k+'S']=shaded(v,.67,3);tones[k+'H']=shaded(v,1.08,24)
 }
 if(hues.size>192)hues.clear()
 hues.set(key,tones)
 return tones
}
/** Camera-relative yaw with 5° of hysteresis. turn 0 faces the viewer. */
export function sector(angle:number,last?:number){
 const n=((angle*4/Math.PI)%8+8)%8
 if(last!==undefined&&Math.abs((n-last+12)%8-4)<.5+5/45)return last
 return Math.round(n)%8
}
export function cameraTurn(yaw:number,camera:number,last?:number){
 return sector(yaw+Math.PI/4+camera*Math.PI/2,last)
}

const round=(v:number)=>Math.round(v*1000)/1000
const tau=2*Math.PI
// Same native isometric metre projection; a native world actor height is
// 1.225*1.75 world pixels per metre. The crate rotates with the eight-way
// body, its longer axis fore/aft for a natural one-hand side carry.
const rigMetre=vertical/(1.225*1.75)
export function heldCratePoint(turn:number,x:number,y:number,z=0){
 const angle=turn*Math.PI/4,fx=Math.sin(angle),forward=Math.cos(angle)
 return [rigMetre*Math.SQRT2*(fx*x+forward*y),rigMetre*(Math.SQRT1_2*(forward*x-fx*y)-z)]
}
export const heldCrateGrip=(turn:number,wrist:number)=>heldCratePoint(turn,-.08,-wrist*crateHalfWidth,crateHeight-.018)

/** All lateral offsets use the actor's left/right sides. Only a local face or prop is flipped. */
export function figure(a:Look,gear:Clothing,q:Pose){
 const result:Piece[]=[]
 const {turn,hold}=q,angle=turn*Math.PI/4,fx=Math.sin(angle),forward=Math.cos(angle),side=fx<0?-1:1,depth=Math.abs(forward)
 const front=forward>-.1,facing=forward>.1,build=[.86,1,1.16][a.build]
 const gait=q.walk,step=q.step*tau,breath=Math.sin(q.time*tau/3.6),bend=q.crouch,high=hold?.startsWith('ranged_')
 const boxed=['power_05','auto_01','clinic_05'].includes(hold??'')
 const wrist=a.hand===0?-1:1
 const soloCrate=hold==='home_05'&&!q.down&&!q.vehicleSeat&&!q.push&&!q.swing
 const bicycle=q.bike===true,seated=q.vehicleSeat,driving=seated==='driver'
 const far=side,near=-side
 const bikeHip=bicycle?heldCratePoint(turn,-.12,0,.91):undefined
 const hipX=bikeHip?pivot.x+bikeHip[0]:96+Math.sin(step)*gait*1.6-fx*bend*8
 const hipY=bikeHip?pivot.y+bikeHip[1]:98+Math.abs(Math.sin(step))*2.2*gait+bend*(23-3*forward)+(seated?18:0)
 const thrust=q.push??0
 const lean=bicycle?13:3*gait+10*bend+(q.sick?7:0)+thrust*8
 const bodyY=hipY+breath*.8+forward*lean*.32
 const bodyX=hipX+fx*lean
 const chestWidth=build*(.72+.28*depth)
 // The physical catalogue uses one hand. Carry at the dominant hip and
 // grip the inner long rim; the other hand retains its ordinary gait.
 const crateSide=wrist*20*build,crateForward=12,crateFront=forward*crateForward-fx*crateSide>=0
 const crateAnchor=soloCrate?{x:bodyX+forward*crateSide+fx*crateForward,y:bodyY+12-fx*crateSide*.35+forward*crateForward*.4}:undefined
 const earlyNear=!!crateAnchor&&!crateFront&&wrist===near

 const wheel=driving?{x:bodyX+fx*19,y:bodyY-30+forward*5,sx:.38+.62*depth,sy:.80,rotation:(q.vehicleSteer??0)*.44*(forward<0?-1:1)}:undefined
 const shirt=gear.coat||gear.mid||gear.shirt
 const sleeves=shirt&&shirt!=='wear_01'
 const pack=gear.back
 const pt=(x:number,y:number):Joint=>({x,y})
 const place=(id:string,x:number,y:number,sx=1,sy=1,rotation=0)=>{
  if(!shapes[id])throw Error('Неизвестный слой '+id)
  result.push({id,x:round(x),y:round(y),rotation:round(rotation),sx:round(sx),sy:round(sy)})
 }
 const bone=(id:string,from:Joint,to:Joint,length:number,width:number)=>{
  const dx=to.x-from.x,dy=to.y-from.y
  place(id,from.x,from.y,width,Math.max(.32,Math.hypot(dx,dy)/length),Math.atan2(-dx,dy))
 }
 if(q.down){
  // Crawl on forearms and knees. Project the planted contacts before drawing each limb.
  const floor=(along:number,across:number,height:number)=>pt(pivot.x+fx*along+forward*across,
   pivot.y+.47*(forward*along-fx*across)-height)
  const cycle=Math.min(1,gait*6)
  const hip=floor(-4,0,10),shoulder=floor(31,0,16+breath*1.35)
  const reach=Math.hypot(shoulder.x-hip.x,shoulder.y-hip.y)
  const angle=Math.atan2(shoulder.x-hip.x,hip.y-shoulder.y)
  function crawl(j:number){
   const a0=j*Math.sin(step)*cycle
   const seat=floor(-4,j*6*build,9)
   const knee=floor(-30+a0*7,j*(14+a0*3),4)
   const ankle=floor(-57+a0*8,j*10,3+Math.max(0,a0)*4)
   bone('thigh',seat,knee,33,build)
   bone(gear.pants==='wear_13'?'calf':'shin',knee,ankle,30,build)
   if(gear.knees)place('pad',knee.x,knee.y)
   place('sole',ankle.x,ankle.y,-side*.82,.9)
   const arm=floor(31,j*13*build,15)
   const elbow=floor(25-6*a0,j*20*build,3)
   const hand=floor(44-6*a0,j*16*build,2+Math.max(0,-a0)*4)
   bone('upper',arm,elbow,21,build)
   bone(sleeves?'lower':'forearm',elbow,hand,18,build)
   place(gear.gloves?'glove':'hand',hand.x,hand.y,j*build,build,-fx*1.2)
  }
  crawl(far)
  place('hips',hip.x,hip.y,build,.9,angle)
  place('torso',hip.x,hip.y,build,reach/36,angle)
  if(gear.vest)place('vest',hip.x,hip.y,build,reach/36,angle)
  if(pack)place('ruck',hip.x,hip.y-6,build,reach/42,angle)
  crawl(near)
  const skull=floor(45,0,17+breath)
  place('face',skull.x,skull.y)
  if(front)place('nose',skull.x+fx*4,skull.y+4)
  else place('backHead',skull.x,skull.y)
  place(gear.head?'helmet':'hair'+a.hair,skull.x,skull.y+3,side,1)
  return result
 }
 function leg(j:number){
  // The actual measured stride phase/pace is unchanged. The injured
  // side takes a shorter, lower swing within existing joint geometry;
  // the other healthy leg and upper body use exact original arithmetic.
  const impaired=!!(q.limp&&(q.limp&(j>0?1:2)))&&!seated&&!q.action&&!q.push&&!q.swing&&bend===0&&gait>.02
  const swing=(impaired?gait*.56:gait)*Math.cos(step)*j
  const raised=(impaired?gait*.43:gait)*Math.max(0,-j*Math.sin(step))
  const reach=swing*(18-6*bend)
  const offset=j*(6.6+bend*3)*build
  const px=hipX+forward*offset
  const py=hipY-fx*offset*.34
  const from=pt(px,py)
  const seatedKnee=seated?pt(px+fx*27,py+13+forward*8):undefined
  const pedal=bicycle?heldCratePoint(turn,.04+j*Math.cos(step)*.17,j*.16,.34+j*Math.sin(step)*.14):undefined
  const ankle=pedal?pt(pivot.x+pedal[0],pivot.y+pedal[1]):seatedKnee?pt(seatedKnee.x+fx*3,seatedKnee.y+25+forward*2):pt(96+forward*offset*1.25+fx*(reach+bend*3),
   pivot.y-4+forward*reach*.4-fx*offset*.47-raised*8)
  const knee=bicycle?pt((ankle.x+from.x)*.5+fx*12,(ankle.y+from.y)*.5+forward*6):seatedKnee??pt((ankle.x+from.x)*.5+fx*(bend*21+raised*6+2.2),
    (ankle.y+from.y)*.5+forward*(bend*13+raised*3)-raised*3.1)
  bone('thigh',from,knee,33,build)
  if(gear.pants!=='wear_13')bone('pocket',from,knee,33,build)
  bone(gear.pants==='wear_13'?'calf':'shin',knee,ankle,30,build)
  if(gear.feet&&gear.feet!=='guard_12')bone('boot',knee,ankle,30,build)
  if(gear.knees)place('pad',knee.x,knee.y)
  if(q.hurt?.includes(j>0?6:7))place('cut',knee.x,knee.y+6)
  const point=fx+j*.18*depth
  place('sole',ankle.x,ankle.y,(point<0?-1:1)*(.68+.32*Math.abs(fx)),1,raised*.32*side)
 }
 const rotated=fx*lean/39
 function rucksack(){
  if(!pack)return
  const scale=pack==='carry_02'?1.16:.91
  place('ruck',bodyX-fx*11,bodyY+2-forward*4,(.66+depth*.34)*scale,scale,rotated)
 }
 const shoulder=(j:number)=>pt(bodyX+forward*15*j*build,bodyY-35-fx*5*j)
 function arm(j:number){
  const s=shoulder(j)
  const sw=-j*Math.cos(step)*gait
  // Citizen work gestures keep the original shoulder/elbow/hand rig and its
  // far/near layer order. No change to any existing player's poses.
  const activity=!hold&&!thrust&&!q.swing?q.activity:undefined
  const phase=q.time*tau/(activity==='office'?2.8:activity==='work'?1.9:2.4)
  const working=activity&&(activity!=='office'||j===wrist)
  const gesture=working?(activity==='parts'?Math.sin(phase+j*1.8):activity==='work'?Math.sin(phase+j*.9):Math.sin(phase)*.54):0
  const use=boxed||high||!!thrust||!!q.action||!!q.swing||hold&&j===wrist||working
  const extend=(thrust?12+thrust*28:working?12+gesture*(activity==='work'?6:4):use?(boxed?16:high?(j===wrist?17:hold==='ranged_01'||hold==='ranged_02'?20:31):11):sw*18)+(j===wrist?(q.swing??0)*14:0)
  const lateral=j*(boxed?14:high?2.75:working?(activity==='parts'?15+gesture*3:12.5):18)*build
  let tx=bodyX+forward*lateral+fx*extend
  let ty=(bodyY-(thrust?15+thrust*18:boxed?11:high?29:working?10+gesture*2.5:use?12:0))-fx*lateral*.35+forward*extend*.4-Math.abs(sw)*5
  if(crateAnchor&&j===wrist){const [x,y]=heldCrateGrip(turn,wrist);tx=crateAnchor.x+x;ty=crateAnchor.y+y}
  if(bicycle){const [x,y]=heldCratePoint(turn,.52,j*.28,1.06);tx=pivot.x+x;ty=pivot.y+y}
  else if(wheel){
   // Both hands are planted on the same rotated/projected steering ring.
   const gx=j*(forward<0?-1:1)*10.4*wheel.sx,gy=-4.4*wheel.sy,cs=Math.cos(wheel.rotation),sn=Math.sin(wheel.rotation)
   tx=wheel.x+gx*cs-gy*sn;ty=wheel.y+gx*sn+gy*cs
  }else if(seated){tx=bodyX+forward*j*13*build+fx*13;ty=bodyY+6-fx*j*3+forward*3}
  const elbow=driving?pt((s.x+tx)*.5-fx*6+forward*j*5,(s.y+ty)*.5+9):seated?pt((s.x+tx)*.5-fx*3+forward*j*4,(s.y+ty)*.5+5):pt((s.x+tx)*.5-fx*(use?6:3)+forward*j*3,(s.y+ty)*.5+(use?9:1)+forward*2)
  const hand=pt(tx,ty)
  bone('upper',s,elbow,21,build)
  if(!sleeves)bone('sleeve',s,elbow,21,build)
  if(j===1&&gear.coat==='wear_09')bone('stripe',s,elbow,21,build)
  bone(sleeves?'lower':'forearm',elbow,hand,18,build)
  if(gear.arms)place('pad',elbow.x,elbow.y,.8,.8)
  if(q.hurt?.includes(j>0?2:3))place('cut',elbow.x,elbow.y)
  if(hold?.startsWith('melee_')&&j===wrist)place('pry',hand.x,hand.y,side,1,(.42+(q.swing??0)*1.05)*side)
  if(high&&j===wrist)place(hold==='ranged_01'||hold==='ranged_02'?'smallGun':'longGun',hand.x,hand.y,side*(.4+.6*Math.abs(fx)),1,side*forward*.29)
  place(gear.gloves?'glove':'hand',hand.x,hand.y,j*build,build,wheel?wheel.rotation-fx*.9:-fx*(use?1.4:.22))
 }
 function head(){
  const cx=bodyX+rotated*7,cy=bodyY-51+(q.sick?5:0)+bend
  const width=[.95,1.02,1.06,.9][a.face],height=[1,1,.96,1.08][a.face]
  const x=cx+fx*4,y=cy+1.6,mask=gear.head
  const hair='hair'+a.hair
  if(!mask&&a.hair===3&&front)place('bun',cx-fx*7,cy-11)
  place('face',cx,cy,width,height)
  if(a.face===1||a.face===2)place('chin',cx,cy,.95,1)
  const ear=(i:number)=>place('ear',cx+i*depth*8-fx*2,cy+1,i*.9,.9)
  if(front){
   if(a.beard===1)place('stubble',x,y,.9,.95)
   if(a.beard===3)place('beard',x,y,.93,.97)
   if(facing)place('eye',x+side*depth*4,y,side,1)
   place('eye',x-side*(depth*4+.9),y,-side,1)
   place('nose',x+fx*3,y+.1,side,1)
   if(a.beard===2||a.beard===3)place('moustache',x,y)
   place('lips',x+fx,y)
   if(gear.eyes)place('goggles',x,y,side*(.7+depth*.3))
   if(gear.face)place('mask',x,y,.83+.17*depth,1)
  }
  if(!front&&!mask&&a.hair!==0)place('backHead',cx,cy,1.03,1)
  if(!mask)place(hair,cx-fx,cy,side*width,height)
  if(a.hair!==4||mask){
   ear(near)
   if(depth>.9)ear(far)
  }
  if(!front&&!mask&&a.hair===3)place('bun',cx-fx*6,cy-7)
  if(mask)place(mask==='guard_02'?front?'moto':'motoBack':front?'helmet':'hardBack',cx,cy,side,1)
  if(q.hurt?.includes(0))place('cut',cx,cy+2,.65,.6)
 }
 leg(far);leg(near)
 if(front)rucksack()
 if(!front&&boxed)place('box',bodyX+fx*15,bodyY-9+forward*6,.68+depth*.32)
 if(crateAnchor&&!crateFront)place('heldCrate',crateAnchor.x,crateAnchor.y)
 const overlap=driving&&front||facing&&(boxed||high||hold&&far===wrist)&&(!crateAnchor||crateFront||far!==wrist)
 if(wheel&&!front)place('steeringWheel',wheel.x,wheel.y,wheel.sx,wheel.sy,wheel.rotation)
 if(!overlap)arm(far)
 if(earlyNear)arm(near)
 place('hips',hipX,hipY,chestWidth)
 place('neck',bodyX,bodyY)
 const torso=(key:string,shift=0)=>place(key,hipX+forward*shift*build,bodyY-fx*shift*.24,chestWidth,1,rotated)
 torso('torso')
 if(gear.mid==='wear_03'&&!gear.coat)torso('hood')
 else if(front&&(!shirt||shirt==='wear_01'||shirt==='wear_04'))torso('tee')
 else if(front)torso('lapel',fx*4)
 if(sleeves&&front&&shirt!=='wear_03')torso('patch',6)
 if(gear.vest)torso(gear.vest==='guard_14'?'safety':'vest')
 if(pack&&front){torso('strap',-10);torso('strap',10)}
 if(gear.neck)torso('scarf')
 if(seated&&front&&q.vehicleBelt)place('seatBelt',hipX,bodyY,chestWidth*q.vehicleBelt,1,rotated)
 if(gear.waist||gear.pouch)place('pouch',hipX+fx*6,hipY)
 if(q.hurt?.includes(1))place('cut',hipX,bodyY-15)
 if(!front)rucksack()
 if(front&&boxed)place('box',bodyX+fx*15,bodyY-9+forward*6,.68+depth*.32)
 if(crateAnchor&&crateFront)place('heldCrate',crateAnchor.x,crateAnchor.y)
 head()
 if(wheel&&front)place('steeringWheel',wheel.x,wheel.y,wheel.sx,wheel.sy,wheel.rotation)
 if(overlap)arm(far)
 if(!earlyNear)arm(near)
 return result
}

/** Actual native figure contact points in the infected rig's 20px/metre
 * units. Each local point lies on an existing body shape; apply EXACTLY
 * the same rounded figure translation/rotation/scale as paintPerson.
 * No new player pose, weapon, collision sphere or guessed body height. */
export function nativeGripTargets(a:Look,kit:Clothing,pose:Pose){
 const body:[number,number][]=[],legs:[number,number][]=[],s=20/rigMetre
 for(const part of figure(a,kit,pose)){
  const points=part.id==='torso'?[[-10,-33],[10,-33],[-10,-21],[10,-21],[0,-25],[-8,-10],[8,-10]]:
   part.id==='hips'?[[-8,2],[8,2],[0,2]]:
   part.id==='thigh'?[[-3,8],[3,8],[0,19],[0,29]]:
   part.id==='shin'||part.id==='calf'?[[-3,7],[3,7],[-2,19],[2,19],[0,26]]:
   part.id==='sole'?[[0,0],[4,2]]:undefined
  if(!points)continue
  const cs=Math.cos(part.rotation),sn=Math.sin(part.rotation)
  for(const [x,y] of points){
   const u=x*part.sx,v=y*part.sy,point:[number,number]=[(part.x+u*cs-v*sn-pivot.x)*s,(part.y+u*sn+v*cs-pivot.y)*s]
   if(part.id==='torso'||part.id==='hips'||part.id==='thigh'&&y<10)body.push(point)
   if(part.id==='thigh'||part.id==='shin'||part.id==='calf'||part.id==='sole')legs.push(point)
  }
 }
 return {body,legs}
}

const cache=new Map<string,Path2D>()
export function paintPerson(c:CanvasRenderingContext2D,x:number,y:number,height:number,a:Look,kit:Clothing,pose:Pose){
 const layers=figure(a,kit,pose),tones=dyes(a,kit,pose.sick)
 const k=height/vertical
 c.save()
 c.translate(x,y);c.scale(k,k);c.translate(-pivot.x,-pivot.y)
 c.lineJoin=c.lineCap='round'
 c.strokeStyle=tones.ink
 for(const part of layers){
  c.save()
  c.translate(part.x,part.y)
  if(part.rotation)c.rotate(part.rotation)
  c.scale(part.sx,part.sy)
  if(part.id==='heldCrate'){
   const project=(x:number,y:number,z=0)=>heldCratePoint(pose.turn,x,y,z)
   paintNativeCrate(c,project,project,pose.crateFilled,false,1/Math.max(.05,k))
   c.restore();continue
  }
  for(const [color,d,border] of shapes[part.id]){
   let path=cache.get(d)
   if(!path){path=new Path2D(d);cache.set(d,path)}
   c.fillStyle=tones[color]
   c.fill(path)
   if(border){c.lineWidth=border;c.stroke(path)}
  }
  c.restore()
 }
 c.restore()
}
