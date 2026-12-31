/** Visual ambience derived from the same authoritative clock as the HUD.
 * No changes to gameplay visibility, AI, time, battery or server simulation. */
export function ambientDarkness(tick:number,precip=0){
 const minutes=(1100+Math.floor(Math.max(0,tick)/50))%1440
 const smooth=(x:number)=>{const a=Math.max(0,Math.min(1,x));return a*a*(3-2*a)}
 const day=smooth((minutes-300)/150)*(1-smooth((minutes-1080)/180))
 return Math.min(.60,.54*(1-day)+.055*Math.max(0,Math.min(1,precip))*day)
}
type Clip=(ctx:CanvasRenderingContext2D)=>void
type Light={x:number,y:number,radius:number,clip?:Clip}
type LitRoom={clip:Clip}
export function makeAmbientLight(){
 let mask:HTMLCanvasElement|undefined
 return (c:CanvasRenderingContext2D,tick:number,precip:number,light?:Light,room?:LitRoom)=>{
  const opacity=ambientDarkness(tick,precip)
  if(opacity<.004)return
  const {width,height}=c.canvas,tone='rgba(10,21,39,'+opacity.toFixed(3)+')'
  if(!light&&!room){c.save();c.fillStyle=tone;c.fillRect(0,0,width,height);c.restore();return}
  mask??=document.createElement('canvas')
  if(mask.width!==width||mask.height!==height){mask.width=width;mask.height=height}
  const g=mask.getContext('2d');if(!g)return
  g.clearRect(0,0,width,height);g.fillStyle=tone;g.fillRect(0,0,width,height)
  g.save();g.globalCompositeOperation='destination-out'
  if(room){g.save();room.clip(g);g.fillStyle='#ffffff88';g.fillRect(0,0,width,height);g.restore()}
  if(light){
   g.save();light.clip?.(g);g.translate(light.x,light.y);g.scale(1,.63)
   const r=light.radius,falloff=g.createRadialGradient(0,0,0,0,0,r)
   falloff.addColorStop(0,'#fffffff2');falloff.addColorStop(.36,'#ffffffcd');falloff.addColorStop(.72,'#ffffff64');falloff.addColorStop(1,'#ffffff00')
   g.fillStyle=falloff;g.fillRect(-r,-r,r*2,r*2);g.restore()
  }
  g.restore();c.drawImage(mask,0,0)
 }
}
