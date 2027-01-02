/** Rotline Q1.1. Original local-space ink shapes; no external artwork.
 * Units are artwork pixels (20 per screen metre). Each actor is placed by
 * the ordinary world depth queue. No rendering state is sent to the server. */
import type {Mob} from '../sim.ts'
import type {HitZone} from './body.ts'
import type {Form} from './forms.ts'
import {appearanceOf} from './appearance.ts'
import type {CorpseVisual} from './corpses.ts'

type Pair=[number,number]
/** Current rendered target anchors, in this infected rig's local artwork
 * coordinates. They are never stored, replicated, or used by the server. */
export type GripContact={arm:0|1,yaw:number,ground:Pair,body:Pair[],legs:Pair[]}
type Motion={x:number,y:number,level:number,yaw:number,travel:number,speed:number,seed:number,t:number}
type Outfit='civilian'|'shopper'|'medical'|'patient'|'technician'|'officer'|'visitor'
type Shape={form:Form,outfit:Outfit,coat:string,edge:string,pants:string,detail:number,build:number,scar:number}
type Pose={shape:Shape,dir:number,phase:number,gait:number,ground:number,reach:number,call:boolean,attack:boolean,wound:number,private:boolean,windup?:boolean,grip?:GripContact,oldDir?:number}
type Joint={hip:Pair,chest:Pair,head:Pair,shoulder:Pair[],elbow:Pair[],hand:Pair[],knee:Pair[],foot:Pair[],side:number,sideScale:number,depth:number,forward:number}
type Surface=CanvasRenderingContext2D|OffscreenCanvasRenderingContext2D
const TAU=Math.PI*2,ink='#1b282c',skin='#b3aa8d',shadowSkin='#7b806b',hair='#443e39'
const cacheMax=256,cell=64,density=2,pivotX=32,pivotY=51
// Screen-metre envelope of the ORIGINAL active body tile, ground shadow
// and actual caller ring. A 2-device-pixel AA margin is added by the gate.
export const activeSpriteEnvelope={left:-2.1,right:2.1,top:-3,bottom:1} as const
export function activeSpriteTouchesViewport(x:number,y:number,k:number,W:number,H:number){
 if(!Number.isFinite(x+y+k+W+H)||k<=0||W<=0||H<=0)return true
 const b=activeSpriteEnvelope,m=2
 return x+b.right*k+m>=0&&x+b.left*k-m<=W&&y+b.bottom*k+m>=0&&y+b.top*k-m<=H
}

const style:Record<Form,[string,string,string,number,number]>={
 ordinary:['#766759','#ab9575','#49504a',0,1],
 fresh:['#9c5946','#c58362','#384447',1,.84],
 limping:['#69737d','#a6aaa2','#554c45',2,.91],
 heavy:['#776449','#b39764','#424847',3,1.27],
 crawling:['#67786a','#9ca68c','#514d40',4,.94],
 caller:['#805f61','#b99886','#454951',5,.88]
}
const kits=new Map<string,Shape>()
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n))
const sector=(value:number,camera:number)=>(Math.round((value+Math.PI/4+camera*Math.PI/2)*4/Math.PI)%8+8)%8
function hash(key:string){let n=2166136261;for(let i=0;i<key.length;i++)n=Math.imul(n^key.charCodeAt(i),16777619);return n>>>0}
/** Origin is already stable on the server and corpse snapshots. Visual
 * outfits reuse the existing body rig and are a bounded visual family only. */
export function originOutfit(origin?:Mob['origin']):Outfit{
 switch(origin){
  case 'medical':case 'patient':case 'technician':case 'officer':case 'shopper':case 'visitor':return origin
  default:return 'civilian'
 }
}
function kit(m:Mob,seed:number):Shape{
 const form=appearanceOf(m),scar=seed%2
 const outfit=originOutfit(m.origin),key=form+':'+outfit+':'+scar
 let s=kits.get(key)
 if(!s){const [coat,edge,pants,detail,build]=style[form];s={form,outfit,coat,edge,pants,detail,build,scar}
  if(outfit==='medical'){s.coat='#78948a';s.edge='#b3c9b8';s.pants='#607a73'}
  else if(outfit==='patient'){s.coat='#b8ad96';s.edge='#d2c4ac';s.pants='#6d7470'}
  else if(outfit==='technician'){s.coat='#827150';s.edge='#ba9b69';s.pants='#4b5450'}
  else if(outfit==='officer'){s.coat='#596c78';s.edge='#91a5a8';s.pants='#3e4b54'}
  else if(outfit==='shopper'){s.coat=scar?'#8a6e65':'#738083';s.edge='#bea68c';s.pants='#535750'}
  else if(outfit==='visitor'){s.coat='#777b5c';s.edge='#aba27b';s.pants='#575254'}
  kits.set(key,s)
 }
 return s
}
function pose(m:Mob,v:Motion,t:number,camera:number,privacy:boolean,grip?:GripContact):Pose{
 let yaw=v.yaw
 if(m.strike){const dx=m.strike.x,dy=m.strike.y;if(dx*dx+dy*dy>.001)yaw=Math.atan2(dy,dx)}
 const oldDir=sector(yaw,camera),locked=grip&&m.hp>0&&m.grab?.locked===true&&m.grab.arm===grip.arm&&(grip.arm===0||grip.arm===1)&&(m.arms?.[grip.arm]??0)<45&&Number.isFinite(grip.yaw)&&grip.ground.every(Number.isFinite)&&grip.body.length<=64&&grip.legs.length<=64&&[...grip.body,...grip.legs].every(v=>v.every(Number.isFinite))?grip:undefined
 const shape=kit(m,v.seed)
 const rush=(m.rushUntil??0)>t,move=v.speed>.045,gait=move?(rush?2:1):0
 const phase=move?Math.floor(v.travel*8+(v.seed%8))%8:0
 const ground=m.fallUntil!=null?Math.round(4*clamp(1-(m.fallUntil-t)/14,0,1)):m.form==='crawling'?4:0
 const elapsed=m.strike?t-m.strike.start:-1
 const reach=m.grab?3:elapsed<0?m.bashing?2:0:elapsed<7?1:elapsed<13?3:elapsed<20?2:0
 const level=(d:number)=>d>=45?2:d>0?1:0
 const wound=level(m.arms?.[0]??0)+3*level(m.arms?.[1]??0)+9*level(m.legs?.[0]??0)+27*level(m.legs?.[1]??0)
 const windup=m.form==='fresh'&&shape.form==='fresh'&&typeof m.rushWindupUntil==='number'&&m.rushWindupUntil>t&&!rush&&ground===0&&!reach&&!m.callAt&&elapsed<0&&!m.bashing
 const active=locked&&(ground>=2?locked.legs.length:locked.body.length)?locked:undefined,dir=active?sector(active.yaw,camera):oldDir
 const p:Pose={shape,dir,phase,gait,ground,reach,call:!!m.callAt,attack:!!m.bashing||elapsed>=0&&elapsed<13,wound,private:privacy};if(windup)p.windup=true;if(active){p.grip=active;p.oldDir=oldDir}return p
}
function joints(p:Pose):Joint{
 const a=p.dir*Math.PI/4,s=Math.sin(a),d=Math.cos(a),ground=p.ground/4,limp=p.shape.form==='limping',heavy=p.shape.form==='heavy',fresh=p.shape.form==='fresh',caller=p.shape.form==='caller'
 const step=Math.sin(p.phase*Math.PI/4)*(p.gait?1:0),swing=step*(p.gait===2?5:3)
 const sway=(limp?1.1:.55)*step,bob=Math.abs(step)*(p.gait===2?1.6:.8)
 const hip:Pair=[sway-s*5*ground,-17.5+12*ground-bob]
 const warning=p.windup===true&&fresh&&ground===0&&p.reach===0&&!p.call&&!p.attack
 const lean0=(heavy?2.45:limp?3.1:fresh?4.3:caller?1.5:2.05)+(p.gait===2?2.45:0)+ground*8+p.reach*.5
 const lean=warning?lean0+.9:lean0
 const chest:Pair=[hip[0]+s*lean,hip[1]-10.5+(heavy?1.5:0)+ground*6+d*ground*1.6]
 const head:Pair=[chest[0]+s*(1.8+ground*4),chest[1]-8+(p.call?-1:0)+ground*4+d*ground*1.6]
 if(warning)head[1]+=.9 // tuck head between raised shoulders before the real burst
 const shoulder:Pair[]=[],elbow:Pair[]=[],hand:Pair[]=[],knee:Pair[]=[],foot:Pair[]=[]
 for(let i=0;i<2;i++){
  const h=i?-1:1,sd=h*d,fo=d*step,hipSide=h*3.1
  const side=h*5.7*p.shape.build
  const sh:Pair=[chest[0]+d*side,chest[1]+1-s*side*.31+(limp&&i===1?1.6:0)],drag=limp&&i===1?.40:1
  const kt:Pair=[hip[0]+d*hipSide+s*(swing*h*drag*.56-ground*5),hip[1]+8.2-s*hipSide*.31-d*ground*2.7+fo*h*.7-ground*5.5]
  const ft:Pair=[hip[0]+d*hipSide+s*(swing*h*drag-ground*9),-1-Math.max(0,step*h)*2*drag-s*hipSide*.31-d*ground*2]
  const armReach=2.3+p.reach*2.7+(p.gait===2?2:0)+(fresh?1.7:caller?.8:0),back=p.reach?0:swing*h
  const el:Pair=[sh[0]+sd*1.8+s*(armReach*.48-back*.45),sh[1]+6.2-Math.abs(back)*.3-ground*.9+d*armReach*.18]
  const ha:Pair=[el[0]+s*(armReach-back)+sd*.45,el[1]+4.3-p.reach*1.7-(p.call?3:0)+d*armReach*.20+ground*1.2]
  // One discrete anticipatory pose, not a new loop/ring or wider sprite.
  // Severe arm overrides below still own its actual slack relative to shoulder.
  if(warning){sh[1]-=2.2;el[1]-=3;ha[1]-=3.8;el[0]+=s*.2;ha[0]+=s*.5}
  // A severe limb is disabled by the already-authoritative damage model
  // (45), not severed. Preserve the opposite joint and healthy ink exactly.
  // The disabled leg trails low through the actual fall and prone crawl;
  // it never takes the healthy stride or contributes a fictitious foot lift.
  if(p.wound&&Math.floor(p.wound/(i?27:9))%3===2){
   kt[0]=hip[0]+d*hipSide-s*ground*6.1
   kt[1]=hip[1]+8.2-s*hipSide*.31-d*ground*3.3-ground*5.5
   ft[0]=hip[0]+d*hipSide-s*ground*11
   ft[1]=-1-s*hipSide*.31-d*ground*3.1
  }
  // Existing real grasp chooses a working arm. Do not animate this
  // incapacitated arm reaching, calling or striking; it stays slack near
  // the body, folding closer to the floor as the torso falls.
  if(p.wound&&Math.floor(p.wound/(i?3:1))%3===2){
   el[0]=sh[0]+sd*1.5-s*(1.9+ground*1.4)
   el[1]=sh[1]+(1-ground)*5.8+ground*1.8-d*ground*.4
   ha[0]=el[0]+sd*.6-s*(1.6+ground*1.1)
   ha[1]=el[1]+(1-ground)*4+ground*.4
  }
  shoulder.push(sh);elbow.push(el);hand.push(ha);knee.push(kt);foot.push(ft)
 }
 return {hip,chest,head,shoulder,elbow,hand,knee,foot,side:s<0?-1:1,sideScale:s,depth:Math.abs(d),forward:d}
}
type GripProof={arm:0|1,dir:number,beforeGap:number,afterGap:number,contact:boolean,lean:number,hand:Pair,elbow:Pair,shoulder:Pair,target:Pair,upper:number,lower:number,maxUpper:number,maxLower:number,slackError:number,planted:boolean}
const jointDistance=(a:Pair,b:Pair)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const nearestGap=(a:Pair,points:Pair[])=>Math.min(...points.map(b=>jointDistance(a,b)))
/** Only an existing locked working arm may seek a real hero anchor. The
 * screen-space upper/lower segment lengths may foreshorten/extend in
 * projection, but NEVER exceed any original eight-direction native arm
 * for this same form/wound/gait/ground. A short coherent torso lean is
 * bounded to 3px; hip/feet remain planted and a disabled arm stays slack.
 * Impossible contact remains an honest partial reach. */
function gripJoints(p:Pose):{joint:Joint,proof?:GripProof}{
 const j=joints(p),g=p.grip
 if(!g)return {joint:j}
 const i=g.arm,points=p.ground>=2?g.legs:g.body
 if(!points.length||Math.floor(p.wound/(i?3:1))%3===2)return {joint:j}
 const old=joints({...p,dir:p.oldDir??p.dir}),beforeGap=nearestGap(old.hand[i],points)
 const length1=jointDistance(j.shoulder[i],j.elbow[i]),length2=jointDistance(j.elbow[i],j.hand[i]);let maxUpper=length1,maxLower=length2
 for(let dir=0;dir<8;dir++){
  const q=joints({...p,dir});maxUpper=Math.max(maxUpper,jointDistance(q.shoulder[i],q.elbow[i]));maxLower=Math.max(maxLower,jointDistance(q.elbow[i],q.hand[i]))
 }
 // Prefer a real reachable point closest to the original hand, otherwise
 // the smallest possible residual. Stable input order resolves exact ties.
 const reach=maxUpper+maxLower-.04
 const score=(v:Pair)=>Math.max(0,jointDistance(j.shoulder[i],v)-reach)*100+jointDistance(j.hand[i],v)
 const target=points.reduce((a,b)=>score(b)<score(a)?b:a)
 const room=Math.hypot(...g.ground),needed=jointDistance(j.shoulder[i],target)-reach
 const lean=room>.01?clamp(needed+.14,0,3):0
 if(lean>0){
  const x=g.ground[0]/room*lean,y=g.ground[1]/room*lean
  for(const part of [j.chest,j.head,...j.shoulder,...j.elbow,...j.hand]){part[0]+=x;part[1]+=y}
 }
 const baseline=joints(p),other=i===0?1:0
 const relative=(a:Pair,b:Pair):Pair=>[a[0]-b[0],a[1]-b[1]]
 const slackError=jointDistance(relative(j.elbow[other],j.shoulder[other]),relative(baseline.elbow[other],baseline.shoulder[other]))+jointDistance(relative(j.hand[other],j.elbow[other]),relative(baseline.hand[other],baseline.elbow[other]))
 const planted=jointDistance(j.hip,baseline.hip)===0&&j.knee.every((v,n)=>jointDistance(v,baseline.knee[n])===0)&&j.foot.every((v,n)=>jointDistance(v,baseline.foot[n])===0)
 const sh=j.shoulder[i],dx=target[0]-sh[0],dy=target[1]-sh[1],distance=Math.hypot(dx,dy)
 if(distance<.05)return {joint:old}
 // Only use the extra native projection length if actual reach needs it.
 const extra=clamp((distance+.04-length1-length2)/Math.max(.0001,maxUpper+maxLower-length1-length2),0,1)
 let upper=length1+(maxUpper-length1)*extra,lower=length2+(maxLower-length2)*extra
 // A close anchor can fold the forearm instead of reversing the endpoint.
 // Foreshortening is bounded by the other original segment; no arm growth.
 if(distance<Math.abs(upper-lower)+.04){if(upper>lower)upper=Math.min(upper,lower+Math.max(0,distance-.04));else lower=Math.min(lower,upper+Math.max(0,distance-.04))}
 const d=Math.min(distance,upper+lower-.02),ux=dx/distance,uy=dy/distance
 if(d<.04||d<Math.abs(upper-lower))return {joint:old}
 const h:Pair=[sh[0]+ux*d,sh[1]+uy*d],along=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-along*along))
 const e1:Pair=[sh[0]+ux*along-uy*height,sh[1]+uy*along+ux*height],e2:Pair=[sh[0]+ux*along+uy*height,sh[1]+uy*along-ux*height]
 const e=jointDistance(e1,j.elbow[i])<=jointDistance(e2,j.elbow[i])?e1:e2
 j.elbow[i]=e;j.hand[i]=h
 const afterGap=nearestGap(h,points),inside=(v:Pair)=>v[0]>=-pivotX+4&&v[0]<=cell-pivotX-4&&v[1]>=-pivotY+4&&v[1]<=cell-pivotY-4
 // Keep inherited tile/depth envelope; don't add ink outside the old tile.
 // A pose that cannot improve the actual anchor stays on the native old rig.
 if(afterGap>beforeGap+.001||![j.head,j.chest,...j.shoulder,...j.elbow,...j.hand].every(inside))return {joint:old,proof:{arm:i,dir:p.oldDir??p.dir,beforeGap,afterGap:beforeGap,contact:beforeGap<.15,lean:0,hand:old.hand[i],elbow:old.elbow[i],shoulder:old.shoulder[i],target,upper:jointDistance(old.shoulder[i],old.elbow[i]),lower:jointDistance(old.elbow[i],old.hand[i]),maxUpper,maxLower,slackError:0,planted:true}}
 return {joint:j,proof:{arm:i,dir:p.dir,beforeGap,afterGap,contact:afterGap<.15,lean,hand:h,elbow:e,shoulder:sh,target,upper:jointDistance(sh,e),lower:jointDistance(e,h),maxUpper,maxLower,slackError,planted}}
}
function poly(c:Surface,color:string,xy:number[],line=0){
 c.beginPath();c.moveTo(xy[0],xy[1]);for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);c.closePath()
 c.fillStyle=color;c.fill();if(line){c.lineWidth=line;c.strokeStyle=ink;c.stroke()}
}
function limb(c:Surface,a:Pair,b:Pair,wa:number,wb:number,color:string){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.sqrt(dx*dx+dy*dy)||1,nx=dy/l,ny=-dx/l
 poly(c,color,[a[0]-nx*wa,a[1]-ny*wa,a[0]+nx*wa,a[1]+ny*wa,b[0]+nx*wb,b[1]+ny*wb,b[0]-nx*wb,b[1]-ny*wb],.75)
}
function inkBody(c:Surface,p:Pose,j:Joint){
 const {hip,chest,head,side,sideScale:s,forward:f}=j,{coat,edge,pants,detail,build,scar,outfit}=p.shape
 const front=f>=0,far=s>=0?0:1,near=1-far
 const leg=(i:number)=>{
  const sign=i?-1:1,injury=Math.floor(p.wound/(i?27:9))%3
  const root:Pair=[hip[0]+f*sign*2.7,hip[1]-s*sign*.85],k=j.knee[i],foot=j.foot[i]
  const trousers=outfit==='visitor'?.86:outfit==='technician'?1.13:outfit==='officer'?1.04:1
  limb(c,root,k,2.1*build*trousers,1.8*build*trousers,pants)
  if(outfit==='patient'){
   const cuff:Pair=[k[0]+(foot[0]-k[0])*.25,k[1]+(foot[1]-k[1])*.25]
   limb(c,k,cuff,1.85,1.72,pants);limb(c,cuff,foot,1.25,1.03,far===i?shadowSkin:skin)
  }else limb(c,k,foot,1.85*build*trousers,i===0&&detail===2?1.3:1.55*trousers,far===i?'#394242':pants)
  const x=foot[0],y=foot[1]
  poly(c,'#373937',[x-2.3,y-2.6,x+1.6,y-2.5,x+2.6+s*2.1,y-.6+f*.8,x+s*2.5,y+1.3+f*.65,x-2.6,y+.7],.78)
  if(detail===2&&i===1||injury){
   limb(c,k,[k[0]+(x-k[0])*.34,k[1]+(y-k[1])*.34],2.1,1.9,injury&&!p.private?(injury===2?'#803e37':'#a35a4b'):'#b5aa8b')
  }
 }
 const arm=(i:number)=>{
  const sh=j.shoulder[i],el=j.elbow[i],ha=j.hand[i],injury=Math.floor(p.wound/(i?3:1))%3
  limb(c,sh,el,build*(detail===3?2.9:2),detail===1?1.45:1.8,i===far?'#585a50':coat)
  const sleeve:Pair=[el[0]+(ha[0]-el[0])*.43,el[1]+(ha[1]-el[1])*.43]
  limb(c,el,ha,1.6,1.06,injury&&!p.private?'#965346':i===far?shadowSkin:skin)
  if(detail!==1&&detail!==4&&outfit!=='patient')limb(c,el,sleeve,1.78,1.55,coat)
  if(outfit==='patient'&&i===near)limb(c,[ha[0]-(ha[0]-el[0])*.28,ha[1]-(ha[1]-el[1])*.28],ha,1.35,1.25,'#d6c6ab')
  if(p.attack&&injury!==2&&(i===near||Math.floor(p.wound/(near?3:1))%3===2))limb(c,sh,[sh[0]*.5+el[0]*.5,sh[1]*.5+el[1]*.5],1.2,.92,'#c38c52')
  if(injury&&p.private)limb(c,el,sleeve,1.75,1.45,'#c6ba9b')
  const x=ha[0],y=ha[1]
  poly(c,i===far?shadowSkin:skin,[x-1.6,y-.9,x+1.2,y-1.3,x+2.2+s,y+.8,x+1.8+s,y+2.1,x+.3,y+1.2,x-.7,y+2,x-1.6,y+1.4],.65)
 }
 leg(far);leg(near);arm(far)
 const w=build*(4.4+2.15*j.depth)+(outfit==='technician'?.65:outfit==='shopper'?.4:outfit==='patient'?-.25:0),[x,y]=chest,[hx,hy]=hip
 // Independent cuts: split rain shell, rolled singlet, asymmetrical long coat,
 // dockworker's apron, torn smock and a high-necked caller's shawl.
 limb(c,[head[0],head[1]+2.9],[x,y+.4],1.9,2.45,shadowSkin)
 if(detail===3)poly(c,'#635a4a',[x-w-1.6,y+1.6,x-w+1.7,y-3.05,x+w*.63,y-3.3,x+w+1.75,y+.95,x+w*.78,y+3,x-w*.58,y+2.6],.78)
 const long=[1,0,3.8,2.6,1.7,2.4][detail]+(outfit==='patient'?2.1:outfit==='visitor'?1.8:outfit==='technician'?.6:0),collar=detail===5?2.8:0
 poly(c,coat,[x-w,y+1.2,x-w*.62,y-1.85,x-1-s,y-2.35-collar,x+2,y-1.6-collar,x+w*.75,y-1,x+w+1,y+2.2,hx+w*.85,hy+long,hx+w*.25,hy+long+.9,hx-.3,hy+long-1.2,hx-w*.54,hy+long+2*(detail===2?1:0),hx-w*.79,hy+long-.4],1)
 poly(c,'#26373855',[x-w,y+1.6,x-w*.48,y+2.7,hx-w*.12,hy+long-.7,hx-w*.75,hy+long-.2])
 if(detail===0){ // unbuttoned cardigan, contrasting edge/pocket
  poly(c,edge,[x+s*1.1,y-.5,x+s*1.1+2,y+.2,hx+1,hy-.4,hx-.6,hy+1]);poly(c,pants,[x-w*.6,y+5,x-1.8,y+5.5,x-2,y+7.5,x-w*.66,y+7])
 }else if(detail===1){ // high shoulder straps and torn runner's sash
  poly(c,edge,[x-w+1,y+1,x-w+3,y,x+w-1,y+6,x+w-1,y+8]);poly(c,'#4c6059',[hx-3,hy-2,hx+w*.86,hy-1,hx+w*.7,hy+1,hx-3,hy+.2])
 }else if(detail===2){
  poly(c,edge,[x-w*.4,y-.6,x+1,y+.3,hx-.6,hy+long,hx-2.35,hy+long-1.3]);poly(c,'#4d5055',[hx-4,hy-.4,hx-.1,hy-1.1,hx-1,hy+long-1.1,hx-4.1,hy+long])
 }else if(detail===3){
  poly(c,edge,[x-w*.55,y,x-w*.23,y,x-w*.03,y+3,x+w*.43,y+2.4,x+w*.54,y,hx+w*.7,hy+long,hx-w*.53,hy+long]);poly(c,'#6e563c',[x-w*.18,y+6,x+w*.41,y+5.7,x+w*.34,y+8.8,x-w*.2,y+8.7])
 }else if(detail===4){
  poly(c,edge,[x-w,y+2,x-1,y-.8,x+w*.75,y+2.3,x+w*.42,y+4.4,x-2,y+1.8,x-w+1,y+4])
 }else{
  poly(c,edge,[x-w-1,y+1.1,x-1,y-2.4,x+w*.8,y-.8,x+w+1.1,y+3.1,x+w*.13,y+1.6,hx+2.5,hy-1.2,x-2,y+1.5,x-w*.8,y+4])
 }
 // Distinct clothing construction, not a swap of RGB tints. All seams,
 // badges and fabric are painted with the same native ink and body anchors.
 // No helmet/weapon/armour added unless the physical origin owns it.
 if(outfit==='medical'){
  poly(c,edge,[x-w*.72,y+.5,x-w*.21,y-1.6,x+.4,y+2.7,x+w*.25,y-1.2,x+w*.66,y+.4,x+.4,y+4.4],.45)
  poly(c,'#516e66',[x-w*.58,y+4.1,x-w*.16,y+4.2,x-w*.12,y+7.5,x-w*.56,y+8.1],.45)
  if(front)poly(c,'#d7cdb5',[x+w*.25,y+3,x+w*.52,y+3.1,x+w*.57,y+4.6,x+w*.27,y+4.5])
 }else if(outfit==='patient'){
  poly(c,'#ede0c1',[x-w*.48,y-.9,x-.6,y+1.5,x+w*.52,y-.9,x+w*.39,y+.8,x-.6,y+3.1,x-w*.46,y+.5])
  for(let n=0;n<3;n++)poly(c,'#8e9282',[x-w*.5+n*.25,y+4+n*2.7,x+w*.52,y+4.5+n*2.7,x+w*.45,y+5.25+n*2.7,x-w*.5+n*.25,y+4.7+n*2.7])
  poly(c,'#8e9282',[hx-w*.68,hy+long-.7,hx-w*.1,hy+long-1.5,hx+w*.7,hy+long-.4,hx-w*.02,hy+long+.45])
 }else if(outfit==='technician'){
  poly(c,'#514c40',[x-w*.8,y-.2,x-w*.57,y-1.3,x-w*.23,hy+long,x-w*.48,hy+long])
  poly(c,'#514c40',[x+w*.57,y-1.1,x+w*.8,y-.3,hx+w*.46,hy+long,hx+w*.2,hy+long])
  poly(c,'#b69a68',[x-w*.65,y+3,x+w*.67,y+3.25,x+w*.63,y+4.25,x-w*.63,y+4],.42)
  for(const a of [-1,1])poly(c,'#61513d',[x+a*w*.53-.9,y+6.6,x+a*w*.53+.9,y+6.4,x+a*w*.53+.9,y+9.1,x+a*w*.53-1,y+9.35],.45)
 }else if(outfit==='officer'){
  poly(c,'#41535d',[x-w*.82,y+.15,x-w*.36,y-1.35,x-w*.17,y+1.45,x-w*.69,y+2.05],.55)
  poly(c,'#41535d',[x+w*.36,y-1.35,x+w*.82,y+.15,x+w*.69,y+2.05,x+w*.17,y+1.45],.55)
  poly(c,'#34454c',[hx-w*.7,hy-2.2,hx+w*.7,hy-2,hx+w*.7,hy-.1,hx-w*.7,hy-.3],.48)
  if(front){poly(c,'#b6bc9d',[x+w*.31,y+3.2,x+w*.57,y+3.6,x+w*.48,y+5.15,x+w*.22,y+4.5],.38)
   for(const a of [-1,1])poly(c,'#4e616c',[x+a*w*.43-1.3,y+6,x+a*w*.43+1.3,y+5.8,x+a*w*.43+1.15,y+7.8,x+a*w*.43-1.1,y+7.9],.5)}
 }else if(outfit==='shopper'){
  poly(c,'#5d655b',[x-w*.85,y+1.5,x-w*.55,y-1,x-1,y+1.25,x+w*.4,y-.75,x+w*.7,y+1.45,x+1,y+3.15,x-w*.33,y+2.8],.5)
  poly(c,edge,[hx-w*.78,hy-1.2,hx+w*.7,hy-.8,hx+w*.67,hy+.2,hx-w*.7,hy-.18])
 }else if(outfit==='visitor'){
  poly(c,edge,[x-.7,y-.9,x+.35,y-.4,hx+1.1,hy+1,hx-.15,hy+1.55],.45)
  for(let n=0;n<3;n++)poly(c,'#5d6754',[x-w*.56,y+4+n*2.25,x+w*.54,y+4.4+n*2.25,x+w*.5,y+5+n*2.25,x-w*.52,y+4.75+n*2.25])
 }
 const [xx,yy]=head,hw=(detail===3?4.7:4.15)*(1-.11*Math.abs(s)),hh=detail===5?5.25:4.7
 poly(c,front?skin:shadowSkin,[xx-hw,yy-hh*.48,xx-hw*.7,yy-hh,xx+hw*.46,yy-hh*1.07,xx+hw,yy-hh*.42,xx+hw,yy+1.5,xx+hw*.4+s*.6,yy+hh,xx-hw*.38+s*.5,yy+hh*.88,xx-hw,yy+1.2],.88)
 if(detail!==1)poly(c,hair,[xx-hw,yy-1,xx-hw+.5,yy-hh+.6,xx-1.7,yy-hh-.9,xx+hw-.9,yy-hh+.1,xx+hw+.3,yy-2,xx+hw*(s<0?.85:.35),yy-1.9+(front?0:2),xx-s,yy-3+(front?0:3),xx-hw*.6,yy-.9+(front?0:2)])
 if(detail===0||detail===4){ // loose, hanging locks below the crown
  poly(c,hair,[xx-hw*.7,yy-hh*.48,xx+hw*.3,yy-hh*.78,xx+hw*.64,yy-hh*.32,xx+hw*.3,yy+.5,xx,yy-.85,xx-1.35,yy+.95,xx-1.45,yy-1.3,xx-hw*.75,yy-.45])
 }else if(detail===1){ // closely cropped hair, with a bare temple
  poly(c,'#747565',[xx-hw*.81,yy-hh*.57,xx-2,yy-hh*1.03,xx+hw*.49,yy-hh,xx+hw*.78,yy-hh*.62,xx+s,yy-hh*.48])
 }else if(detail===2){ // displaced knitted cap
  poly(c,'#555b62',[xx-hw-1,yy-2.1,xx-hw+.1,yy-hh-.9,xx+1,yy-hh-1.75,xx+hw,yy-hh*.74,xx+hw+1,yy-1.85,xx+s*1.35,yy-2.65,xx-hw*.51,yy-.75],.65)
 }else if(detail===3){ // broad weathered brow
  poly(c,'#625f50',[xx-hw-.2,yy-1.1,xx-hw+.1,yy-2.7,xx+hw*.78,yy-2.4,xx+hw+.3,yy-.9,xx,yy-1.7])
 }
 // The occupational family also changes the face/head silhouette:
 // close-fitting fabric medical cap, patient scalp and small dressing,
 // workman's short hair, officer's fabric service cap, civilian haircuts.
 if(outfit==='medical'){
  poly(c,'#a8b8a5',[xx-hw-.5,yy-2.25,xx-hw+.4,yy-hh-1.25,xx+hw*.42,yy-hh-1.4,xx+hw+.5,yy-hh*.35,xx+hw*.58,yy-1.6,xx-hw*.7,yy-1.45],.72)
  poly(c,'#778f83',[xx-hw*.75,yy-2.8,xx+hw*.6,yy-2.95,xx+hw*.55,yy-2,xx-hw*.72,yy-1.72])
 }else if(outfit==='patient'){
  poly(c,front?skin:shadowSkin,[xx-hw+.2,yy-2.05,xx-hw+.8,yy-hh+.35,xx+hw*.43,yy-hh+.2,xx+hw*.83,yy-2.25,xx+1,yy-2.75,xx-hw*.7,yy-1.5])
  poly(c,'#e1cfad',[xx-hw-.22,yy-hh*.56,xx+hw*.6,yy-hh*.78,xx+hw+.12,yy-hh*.53,xx+hw*.75,yy-hh*.24,xx-hw*.5,yy-hh*.32],.4)
 }else if(outfit==='technician'){
  poly(c,'#696854',[xx-hw*.86,yy-hh*.55,xx-hw*.44,yy-hh-.25,xx+hw*.43,yy-hh*.95,xx+hw*.87,yy-hh*.5,xx+hw*.37,yy-hh*.56,xx-1,yy-hh*.53],.45)
 }else if(outfit==='officer'){
  poly(c,'#414f57',[xx-hw-.6,yy-2.65,xx-hw+.2,yy-hh-1.35,xx+hw*.68,yy-hh-1.12,xx+hw+.7,yy-2.55,xx+hw*.65,yy-1.8,xx-hw*.7,yy-1.85],.75)
  poly(c,'#26363e',[xx-hw*.85,yy-2,xx+hw*.75+s*.6,yy-2.1,xx+hw*.87+s*1.35,yy-1.3,xx-hw*.72,yy-1.2],.54)
 }else if(outfit==='shopper'){
  const longHair=scar?'#5a493c':'#3e4140'
  poly(c,longHair,[xx-hw-.6,yy-2.7,xx-hw+.15,yy-hh-.7,xx+hw*.58,yy-hh-1,xx+hw+.5,yy-.6,xx+hw*.5,yy+hh*.72,xx+hw*.1,yy+hh*.23,xx+hw*.29,yy-2.5,xx-hw*.32,yy-2.65,xx-hw*.65,yy+hh*.52,xx-hw-1,yy+hh*.62],.48)
 }else if(outfit==='visitor'){
  poly(c,'#8f8271',[xx-hw*.86,yy-hh*.46,xx-hw*.35,yy-hh-.36,xx+hw*.64,yy-hh*.86,xx+hw*.8,yy-hh*.3,xx+hw*.1,yy-hh*.6,xx-hw*.32,yy-hh*.43],.48)
 }
 if(f>-.6){
  poly(c,shadowSkin,[xx-hw*.6,yy+.85,xx-hw*.06,yy+.9,xx+s*.5,yy+2.5,xx-hw*.39,yy+3.1])
  if(scar&&p.shape.form!=='heavy')poly(c,'#816c63',[xx+hw*.6,yy-.9,xx+hw*.79,yy-.45,xx+hw*.4,yy+2.1,xx+hw*.29,yy+1.2])

  poly(c,'#574d40',[xx+s*1.7-1.25,yy-.9,xx+s*1.7+1.7,yy-.7,xx+s*2+.7,yy+.5,xx+s*2-1.1,yy+.5])
  if(j.depth>.6&&front)poly(c,'#655746',[xx-2.85,yy-1.05,xx-1.35,yy-.9,xx-1.4,yy+.1,xx-2.7,yy+.3])
  if(p.call||detail===5)poly(c,'#5b463e',[xx+s-1.35,yy+1.8,xx+s+1.65,yy+1.7,xx+s+.9,yy+(p.call?4.4:3.1),xx+s-1,yy+3.2])
 }else if(scar){
  poly(c,'#777260',[xx-1,yy-3.1,xx+1,yy-3.4,xx+2.4,yy-1.2,xx+.4,yy-1.4])
 }
 arm(near)
}
function offsets(p:Pose,j:Joint){
 const lerp=(a:Pair,b:Pair,f:number):Pair=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]
 return [j.head,lerp(j.chest,j.hip,.43),lerp(j.elbow[0],j.shoulder[0],.25),lerp(j.elbow[1],j.shoulder[1],.25),j.knee[0],j.knee[1]]
}
const zones:HitZone[]=['head','torso','leftArm','rightArm','leftLeg','rightLeg']
type Tile={image:HTMLCanvasElement|OffscreenCanvas,j:Joint,phase?:number,gripProof?:GripProof}
const phaseClasses=[0,1,2,1,0,5,6,5] as const
export function infectedRenderer(reuseActiveTiles=true,diagnose=false,canonicalPhase=true){
 let activeMisses=0,activeCreates=0,activeReuses=0,activePaints=0,phaseAliasHits=0
 let tracks=new Map<string,Motion>(),current=new WeakMap<Mob,Motion>(),prevTick=-1
 const frames=new Map<string,Tile>(),remainsFrames=new Map<string,Tile>()
 let gripScratch:HTMLCanvasElement|OffscreenCanvas|undefined,gripPaints=0
 const remainMax=128,collapseTicks=8
 let falls=new Set<string>(),remainsBuilds=0
 function reset(){tracks.clear();current=new WeakMap();prevTick=-1;falls.clear()}
 /** A disappearing live member never implies death. A collapse requires both
  * the explicit persisted death record and a recent previously observed actor. */
 function observeCorpses(bodies:CorpseVisual[],t:number){
  const now=new Set<string>()
  if(t>=prevTick)for(const body of bodies)if(t>=body.at&&t-body.at<collapseTicks&&
    (falls.has(body.uid)||body.at>=prevTick&&tracks.has(body.uid)))now.add(body.uid)
  falls=now
 }
 /** Only public motion is observed. Offscreen/dormant removals are never
  * misinterpreted as deaths; they are simply forgotten on the next snapshot. */
 function observe(mobs:Mob[],t:number){
  if(t<prevTick)reset()
  const next=new Map<string,Motion>(),fresh=new WeakMap<Mob,Motion>()
  for(let i=0;i<mobs.length;i++){
   const m=mobs[i],key=m.uid??m.remains??('legacy:'+i),last=tracks.get(key),level=m.level??0
   const dt=last?t-last.t:0,dx=last?m.x-last.x:0,dy=last?m.y-last.y:0,dist=Math.hypot(dx,dy)
   const clean=!!last&&last.level===level&&dt>=0&&dt<=16&&dist<=Math.max(.35,dt*.35)
   const seed=last?.seed??hash(key),travel=clean?last!.travel+dist*(m.form==='crawling'?.91:m.form==='limping'?.86:.72):0
   const v={x:m.x,y:m.y,level,t,seed,travel,speed:clean&&dt>0?dist*20/dt:clean?last!.speed:0,yaw:clean&&dist>.0005?Math.atan2(dy,dx):clean?last!.yaw:(seed%8)*Math.PI/4}
   next.set(key,v);fresh.set(m,v)
  }
  tracks=next;current=fresh;prevTick=t
 }
 function get(m:Mob,t:number,camera:number,privacy:boolean,grip?:GripContact){
  const v=current.get(m)
  if(!v)return undefined
  return pose(m,v,t,camera,privacy,grip)
 }
 function tile(p:Pose){
  const sh=p.shape,phase=canonicalPhase&&p.gait?(phaseClasses[p.phase]??p.phase):p.phase
  const key=[sh.form,sh.outfit,sh.coat,sh.scar,p.dir,phase,p.gait,p.ground,p.reach,+p.call,+p.attack,p.wound,+(p.private&&p.wound>0)].join('|')+(p.windup?'|windup':'')
  let b=frames.get(key)
  if(b){if(diagnose&&b.phase!==p.phase)phaseAliasHits++;return b}
  if(diagnose)activeMisses++
  const oldest=frames.size>=cacheMax?frames.keys().next().value:undefined
  const evicted=oldest!==undefined&&reuseActiveTiles?frames.get(oldest):undefined
  const reusableContext=evicted?.image.getContext('2d') as (Surface&{reset?:()=>void})|null|undefined
  // Only recycle an evicted active bitmap when the browser supports a
  // complete Canvas 2D reset (pixels, transform, alpha, composite, clip,
  // state stack and styles). The original allocation path is the fallback.
  // Cache identity, FIFO order, drawing code and corpse tiles are unchanged.
  const reuse=!!(evicted&&typeof reusableContext?.reset==='function')
  const image=reuse?evicted!.image:typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(cell*density,cell*density):Object.assign(document.createElement('canvas'),{width:cell*density,height:cell*density})
  const g=reuse?reusableContext!:image.getContext('2d') as Surface|null
  const j=joints(p)
  if(!g)return
  if(reuse){reusableContext!.reset!();if(diagnose)activeReuses++}
  else if(diagnose)activeCreates++
  g.scale(density,density);g.translate(pivotX,pivotY);g.lineJoin='round';g.lineCap='round';inkBody(g,p,j)
  b={image,j,phase:p.phase}
  if(oldest!==undefined)frames.delete(oldest)
  frames.set(key,b);return b
 }
 /** At most ONE reusable dynamic scratch bitmap for all actual locked
  * reaches. Draw synchronously before reuse; no target or float in the
  * ordinary 256-tile cache, and no new corpse/idle tile. */
 function displayTile(p:Pose):Tile|undefined{
  if(!p.grip)return tile(p)
  const {joint,proof}=gripJoints(p)
  if(!gripScratch)gripScratch=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(cell*density,cell*density):Object.assign(document.createElement('canvas'),{width:cell*density,height:cell*density})
  const g=gripScratch.getContext('2d') as (Surface&{reset?:()=>void})|null
  if(!g)return
  if(typeof g.reset==='function')g.reset();else{g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,cell*density,cell*density)}
  g.save();g.scale(density,density);g.translate(pivotX,pivotY);g.lineJoin='round';g.lineCap='round';inkBody(g,p,joint);g.restore()
  return {image:gripScratch,j:joint,phase:p.phase,gripProof:proof}
 }
 function paintPose(c:CanvasRenderingContext2D,p:Pose,x:number,y:number,k:number){
  const b=displayTile(p);if(!b)return
  const sc=k/20
  c.save();c.translate(x,y);c.scale(sc,sc)
  c.fillStyle='#19242270';c.beginPath()
  c.ellipse(0,0,(p.shape.form==='heavy'?9:7)+p.ground,3.3+p.ground*.25,0,0,TAU);c.fill()
  c.drawImage(b.image,-pivotX,-pivotY,cell,cell)
  if(p.call){
   const [hx,hy]=(b.phase===p.phase?b.j:joints(p)).head;c.strokeStyle='#e4b976';c.lineWidth=1.15
   c.beginPath();c.arc(hx,hy,7.8,Math.PI*1.1,Math.PI*1.88);c.stroke()
  }
  c.restore();return b.gripProof
 }
 function paint(c:CanvasRenderingContext2D,m:Mob,x:number,y:number,k:number,t:number,camera:number,privacy:boolean,grip?:GripContact){
  const p=get(m,t,camera,privacy,grip);if(p){if(diagnose)activePaints++;const proof=paintPose(c,p,x,y,k);if(proof){gripPaints++;if(diagnose){performance.mark('rotline.gripContact',{detail:{...proof,uid:m.uid,target:m.grab?.target,tick:t,camera,k,x,y}});if(performance.getEntriesByName('rotline.gripContact').length>512)performance.clearMarks('rotline.gripContact')}}if(diagnose&&p.windup){performance.mark('rotline.freshWindup',{detail:{uid:m.uid,tick:t,dir:p.dir}});if(performance.getEntriesByName('rotline.freshWindup').length>512)performance.clearMarks('rotline.freshWindup')}}
 }
 /** Exact same native active body tile. For a proven earlier foreground
  * actor, erase only its actual silhouette from a temporary vehicle layer;
  * never punch a hole for the separate ground shadow or call marker. */
 function paintMask(c:CanvasRenderingContext2D,m:Mob,x:number,y:number,k:number,t:number,camera:number,privacy:boolean,grip?:GripContact){
  const p=get(m,t,camera,privacy,grip),b=p&&displayTile(p);if(!b)return
  const sc=k/20;c.save();c.translate(x,y);c.scale(sc,sc);c.drawImage(b.image,-pivotX,-pivotY,cell,cell);c.restore()
 }
 /** Original coat/head/limb geometry, projected along the ground plane with
  * a centred pivot. Independent cache prevents corpses evicting active gait art. */
 function remainsTile(p:Pose){
  const sh=p.shape,key=[sh.form,sh.outfit,sh.coat,sh.scar,p.dir,p.wound,+(p.private&&p.wound>0)].join('|')
  const cached=remainsFrames.get(key);if(cached)return cached
  const image=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(cell*density,cell*density):Object.assign(document.createElement('canvas'),{width:cell*density,height:cell*density}),g=image.getContext('2d') as Surface|null
  if(!g)return
  const asleep={...p,dir:sh.scar?4:0,ground:0,gait:0,phase:0,reach:0,call:false,attack:false},j=joints({...asleep,wound:0})
  // Settled corpse joints were already relaxed, not an active damaged gait.
  // Keep their original raster exactly, including actual wound ink below.
  // Relax and slightly bend the original articulated limbs; clothes and wounds
  // use the same inkBody code, never a generic corpse texture or hero sprite.
  j.knee[0][0]-=2.2;j.foot[0][0]-=1.6;j.knee[1][0]+=1.3;j.foot[1][1]-=1.9
  j.elbow[0][0]-=3.1;j.hand[0][0]-=2.3;j.elbow[1][0]+=2.2;j.hand[1][0]+=1.4;j.hand[1][1]-=1.5
  const yaw=p.dir*Math.PI/4,s=Math.sin(yaw),d=Math.cos(yaw)
  g.scale(density,density);g.translate(cell/2,cell/2);g.lineJoin='round';g.lineCap='round'
  g.transform(d,-s*.5,-s,-d*.5,0,0)
  g.fillStyle='#19242270';g.beginPath();g.ellipse(0,-.8,9.5*sh.build,21,0,0,TAU);g.fill()
  g.translate(0,17.5);inkBody(g,asleep,j)
  const b={image,j};if(remainsFrames.size>=remainMax)remainsFrames.delete(remainsFrames.keys().next().value!)
  remainsFrames.set(key,b);remainsBuilds++;return b
 }
 function paintCorpse(c:CanvasRenderingContext2D,body:CorpseVisual,x:number,y:number,k:number,t:number,camera:number,privacy:boolean){
  const seed=hash(body.uid),m:Mob={...body,hp:0,cool:0},v:Motion={x:body.x,y:body.y,level:body.level??0,yaw:body.yaw,travel:0,speed:0,t,seed}
  const p=pose(m,v,t,camera,privacy),elapsed=t-body.at
  // The old crawling/falling rig is only the short visible collapse. Old
  // bodies, reconnects and off-screen re-entry directly use the settled art.
  if(falls.has(body.uid)&&elapsed>=0&&elapsed<collapseTicks&&body.form!=='crawling'){
   paintPose(c,{...p,ground:Math.min(3,Math.floor(elapsed*4/collapseTicks)),gait:0,phase:0},x,y,k);return
  }
  const tile=remainsTile(p);if(!tile)return
  const size=cell*k/20
  c.drawImage(tile.image,x-size/2,y-size/2,size,size)
 }
 function activeStats(){return {cached:frames.size,capacity:cacheMax,misses:activeMisses,created:activeCreates,reused:activeReuses,painted:activePaints,phaseAliasHits}}
 function corpseStats(){return {cached:remainsFrames.size,created:remainsBuilds,collapsing:falls.size}}
 /** Match visible anatomy, especially a prone body or a north-facing left
  * arm. The server still owns damage and reach; offsets are only UI metres. */
 function parts(m:Mob,t:number,camera:number,grip?:GripContact){
  const p=get(m,t,camera,false,grip);if(!p)return []
  const j=p.grip?gripJoints(p).joint:joints(p),points=offsets(p,j),r=[.38,.42,.23,.23,.21,.21],size=Math.max(.7,1-p.ground/8)
  return zones.map((zone,i)=>({zone,x:points[i][0]/20,y:points[i][1]/20,r:r[i]*size}))
 }
 function gripGeometry(m:Mob,t:number,camera:number,grip?:GripContact){const p=get(m,t,camera,false,grip);return p?.grip?gripJoints(p).proof:undefined}
 function gripStats(){return {scratch:gripScratch?1:0,painted:gripPaints}}
 return {observe,observeCorpses,paint,paintMask,paintCorpse,parts,reset,corpseStats,activeStats,gripGeometry,gripStats}
}



/** Focused native RGBA proof for the complete discrete joint state grid
 * affected by the visual phase alias. Real Canvas, isolated test poses.
 * All outfit/wound/scar/privacy/attack states are exercised in rotation;
 * wounds can alter disabled joints, but none alter the underlying sine dependency. */
export function proveNativePhasePixels(){
 const images=[new OffscreenCanvas(cell*density,cell*density),new OffscreenCanvas(cell*density,cell*density)]
 const contexts=images.map(v=>v.getContext('2d',{willReadFrequently:true})!)
 const forms=Object.keys(style) as Form[],outfits:Mob['origin'][]=['resident','shopper','medical','patient','technician','officer','visitor']
 let comparisons=0,pixels=0
 const covered={forms:new Set<string>(),outfits:new Set<string>(),wounds:new Set<number>(),ground:new Set<number>(),reach:new Set<number>(),private:new Set<boolean>(),attack:new Set<boolean>(),scar:new Set<number>()}
 function raster(p:Pose,index:number){
  const g=contexts[index] as OffscreenCanvasRenderingContext2D&{reset:()=>void};g.reset();g.scale(density,density);g.translate(pivotX,pivotY);g.lineJoin='round';g.lineCap='round';inkBody(g,p,joints(p))
  const data=g.getImageData(0,0,cell*density,cell*density).data
  return new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4)
 }
 for(const form of forms)for(let dir=0;dir<8;dir++)for(let gait=1;gait<=2;gait++)for(let ground=0;ground<5;ground++)
  for(let reach=0;reach<4;reach++)for(const call of [false,true])for(const [a,b] of [[0,4],[1,3],[5,7]]){
   const variant=comparisons,origin=outfits[variant%outfits.length],scar=Math.floor(variant/7)%2,wound=variant%81,privacy=Math.floor(variant/81)%2===1,attack=Math.floor(variant/162)%2===1
   const shape=kit({form,appearanceForm:form,origin,x:0,y:0,hp:100,cool:0},scar)
   const common={shape,dir,gait,ground,reach,call,attack,wound,private:privacy}
   const x=raster({...common,phase:a},0),y=raster({...common,phase:b},1)
   for(let i=0;i<x.length;i++){if(x[i]!==y[i])return {same:false,comparisons,pixels,form,origin,scar,wound,privacy,attack,dir,gait,ground,reach,call,a,b,pixel:i,old:x[i],alias:y[i]};pixels++}
   comparisons++;covered.forms.add(form);covered.outfits.add(shape.outfit);covered.wounds.add(wound);covered.ground.add(ground);covered.reach.add(reach);covered.private.add(privacy);covered.attack.add(attack);covered.scar.add(scar)
  }
 return {same:true,comparisons,pixels,coverage:Object.fromEntries(Object.entries(covered).map(([k,v])=>[k,v.size]))}
}

/** Focused exact envelope proof for every original native joint state.
 * Ink body and mask are clipped by the actual 64 artwork-pixel tile;
 * only the real shadow/caller arc can extend beyond its bitmap. */
export function proveActiveSpriteEnvelope(){
 let left=-pivotX/20,right=(cell-pivotX)/20,top=-pivotY/20,bottom=(cell-pivotY)/20,poses=0
 for(const form of Object.keys(style) as Form[]){
  const shape=kit({form,appearanceForm:form,x:0,y:0,hp:100,cool:0},0)
  for(let dir=0;dir<8;dir++)for(let phase=0;phase<8;phase++)for(let gait=0;gait<3;gait++)
   for(let ground=0;ground<5;ground++)for(let reach=0;reach<4;reach++)for(const call of [false,true]){
    const p={shape,dir,phase,gait,ground,reach,call,attack:false,wound:0,private:false},shadowX=((form==='heavy'?9:7)+ground)/20,shadowY=(3.3+ground*.25)/20;poses++
    left=Math.min(left,-shadowX);right=Math.max(right,shadowX);top=Math.min(top,-shadowY);bottom=Math.max(bottom,shadowY)
    if(call){const [x,y]=joints(p).head,r=7.8+1.15/2;left=Math.min(left,(x-r)/20);right=Math.max(right,(x+r)/20);top=Math.min(top,(y-r)/20);bottom=Math.max(bottom,(y+r)/20)}
   }
 }
 return {left,right,top,bottom,poses}
}


/** Bounded focused native proof for the new damaged-joint branches. Healthy
 * pixels and settled corpse parity against the previous source are checked
 * in the actual Chromium tool; this proves injured joint/cached phase rules. */
export function proveNativeLimbPose(previousUncropped:(p:Pose)=>Uint8ClampedArray){
 const forms=Object.keys(style) as Form[],outfits:Mob['origin'][]=['resident','shopper','medical','patient','technician','officer','visitor']
 const rasters=[new OffscreenCanvas(cell*density,cell*density),new OffscreenCanvas(cell*density,cell*density)].map(c=>c.getContext('2d',{willReadFrequently:true})!)
 const margin=16,expandedWidth=(cell+2*margin)*density
 const expanded=new OffscreenCanvas(expandedWidth,expandedWidth).getContext('2d',{willReadFrequently:true})!
 const same=(a:Pair,b:Pair)=>Math.abs(a[0]-b[0])<1e-8&&Math.abs(a[1]-b[1])<1e-8
 const relative=(a:Pair,b:Pair):Pair=>[a[0]-b[0],a[1]-b[1]]
 const check=(ok:boolean,label:string)=>{if(!ok)throw Error('Native limb pose '+label)}
 let arms=0,legs=0,phasePairs=0,pixels=0,variant=0,inheritedEdges=0,outsidePixels=0
 function uncropped(p:Pose){
  expanded.reset();expanded.scale(density,density);expanded.translate(pivotX+margin,pivotY+margin);expanded.lineJoin='round';expanded.lineCap='round'
  inkBody(expanded,p,joints(p))
  return expanded.getImageData(0,0,expandedWidth,expandedWidth).data
 }
 function raster(p:Pose,index:number){
  const g=rasters[index] as OffscreenCanvasRenderingContext2D&{reset:()=>void};g.reset();g.scale(density,density);g.translate(pivotX,pivotY);g.lineJoin='round';g.lineCap='round';inkBody(g,p,joints(p))
  const width=cell*density,data=g.getImageData(0,0,width,width).data
  // The original fixed bitmap can already touch its border during extreme
  // healthy lunges. If a changed pose does, render an expanded native
  // canvas and compare all pixels outside the old tile against the exact
  // previous joint geometry. No new clipped alpha is allowed.
  let edge=false
  for(let n=0;n<width;n++)if(data[n*4+3]||data[((width-1)*width+n)*4+3]||data[(n*width)*4+3]||data[(n*width+width-1)*4+3]){edge=true;break}
  if(edge){
   inheritedEdges++
   const original=previousUncropped(p),changed=uncropped(p),lo=margin*density,hi=lo+width
   check(original.length===changed.length,'previous uncropped raster size')
   for(let y=0;y<expandedWidth;y++)for(let x=0;x<expandedWidth;x++)if(x<lo||x>=hi||y<lo||y>=hi){
    const i=(y*expandedWidth+x)*4+3
    if(changed[i]>original[i])throw Error('New clipped limb alpha '+JSON.stringify({form:p.shape.form,dir:p.dir,ground:p.ground,wound:p.wound,phase:p.phase,reach:p.reach,call:p.call,x,y,old:original[i],now:changed[i]}))
    outsidePixels++
   }
  }
  return new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4)
 }
 for(const form of forms)for(let dir=0;dir<8;dir++)for(const ground of [0,2,4]){
  const shape=kit({form,appearanceForm:form,origin:outfits[variant%7],x:0,y:0,hp:100,cool:0},variant%2)
  const base:Pose={shape,dir,ground,phase:2,gait:1+variant%2,reach:3,call:!!(variant%2),attack:true,wound:0,private:!!(variant%3)}
  const healthy=joints(base)
  for(const i of [0,1]){
   const other=1-i,wound=i?6:2,arm=joints({...base,wound}),idle=joints({...base,wound,reach:0,call:false})
   check(same(arm.elbow[other],healthy.elbow[other])&&same(arm.hand[other],healthy.hand[other]),'working arm changed')
   check(same(relative(arm.elbow[i],arm.shoulder[i]),relative(idle.elbow[i],idle.shoulder[i]))&&same(relative(arm.hand[i],arm.shoulder[i]),relative(idle.hand[i],idle.shoulder[i])),'disabled arm reaches or raises')
   check(!same(arm.hand[i],healthy.hand[i]),'disabled arm indistinguishable from reaching healthy arm');arms++
   const legWound=i?54:18,leg=joints({...base,wound:legWound}),opposite=joints({...base,wound:legWound,phase:6})
   check(same(leg.knee[other],healthy.knee[other])&&same(leg.foot[other],healthy.foot[other]),'working leg changed')
   check(same(relative(leg.knee[i],leg.hip),relative(opposite.knee[i],opposite.hip))&&Math.abs(leg.foot[i][0]-leg.hip[0]-(opposite.foot[i][0]-opposite.hip[0]))<1e-8&&leg.foot[i][1]===opposite.foot[i][1],'disabled leg still strides/lifts');legs++
  }
  for(const wound of [2,6,8,18,54,72,80])for(const [a,b] of [[0,4],[1,3],[5,7]]){
   const p={...base,wound,reach:variant%4,call:!!(variant%2),private:!!(variant%3),attack:!!(variant%5)}
   const x=raster({...p,phase:a},0),y=raster({...p,phase:b},1)
   for(let i=0;i<x.length;i++){if(x[i]!==y[i])throw Error('Native damaged phase alias differs at '+i);pixels++}
   phasePairs++
  }
  variant++
 }
 return {arms,legs,phasePairs,pixels,inheritedEdges,outsidePixels,noNewOutsideInk:true,healthyOpposite:true}
}

/** Focused actual native ink proof for the one fresh warning pose. No raster
 * capacity/geometry expansion and no new clipping at the old bitmap edge. */
export function proveNativeFreshWindup(){
 const outfits:Mob['origin'][]=['resident','shopper','medical','patient','technician','officer','visitor'],margin=16,width=(cell+2*margin)*density
 const canvases=[new OffscreenCanvas(width,width),new OffscreenCanvas(width,width)].map(c=>c.getContext('2d',{willReadFrequently:true})!)
 const same=(a:Pair,b:Pair)=>Math.abs(a[0]-b[0])<1e-8&&Math.abs(a[1]-b[1])<1e-8
 const relative=(a:Pair,b:Pair):Pair=>[a[0]-b[0],a[1]-b[1]]
 const raster=(p:Pose,i:number)=>{const c=canvases[i];c.reset();c.scale(density,density);c.translate(pivotX+margin,pivotY+margin);c.lineJoin='round';c.lineCap='round';inkBody(c,p,joints(p));return c.getImageData(0,0,width,width).data}
 const shape=(i:number)=>kit({form:'fresh',appearanceForm:'fresh',origin:outfits[i%outfits.length],x:0,y:0,hp:100,cool:0},i%2)
 let cases=0,raised=0,disabled=0,changedPixels=0,outsidePixels=0,phasePairs=0
 const lo=margin*density,hi=(margin+cell)*density
 for(let dir=0;dir<8;dir++)for(const phase of [0,1,2,6])for(const wound of [0,2,6]){
  const p:Pose={shape:shape(cases),dir,phase,gait:1,ground:0,reach:0,call:false,attack:false,wound,private:!!(cases%2)},warn={...p,windup:true}
  const a=joints(p),b=joints(warn)
  for(const i of [0,1]){
   if(Math.abs(b.shoulder[i][1]-a.shoulder[i][1]+2.2)>1e-8||!same(a.knee[i],b.knee[i])||!same(a.foot[i],b.foot[i]))throw Error('fresh warning must raise actual shoulders without moving legs')
   raised++
   if(Math.floor(wound/(i?3:1))%3===2){
    if(!same(relative(a.elbow[i],a.shoulder[i]),relative(b.elbow[i],b.shoulder[i]))||!same(relative(a.hand[i],a.shoulder[i]),relative(b.hand[i],b.shoulder[i])))throw Error('fresh warning must not activate disabled arm')
    disabled++
   }
  }
  if(Math.abs(b.head[1]-a.head[1]-.9)>1e-8)throw Error('actual tuck')
  const before=raster(p,0),after=raster(warn,1);let difference=0
  for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   const k=(y*width+x)*4
   if(x<lo||x>=hi||y<lo||y>=hi){if(after[k+3]>before[k+3])throw Error('new fresh warning ink outside existing tile');outsidePixels++}
   if(before[k]!==after[k]||before[k+1]!==after[k+1]||before[k+2]!==after[k+2]||before[k+3]!==after[k+3])difference++
  }
  if(!difference)throw Error('fresh warning has no visible native difference')
  changedPixels+=difference;cases++
 }
 for(let dir=0;dir<8;dir++)for(const [a,b] of [[0,4],[1,3],[5,7]]){
  const p:Pose={shape:shape(dir),dir,phase:a,gait:1,ground:0,reach:0,call:false,attack:false,wound:dir%3===1?2:dir%3===2?6:0,private:!!(dir%2),windup:true}
  const x=raster(p,0),y=raster({...p,phase:b},1)
  for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error('fresh warning exact phase alias')
  phasePairs++
 }
 return {cases,raised,disabled,changedPixels,outsidePixels,phasePairs,existingTileExact:true}
}
