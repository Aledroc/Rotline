import type {FuelStation} from './fuel-sites.ts'
type Project=(x:number,y:number,h?:number)=>number[]
type Box=(x:number,y:number,b:number,d:number,h:number,top:string,l:string,r:string)=>void
/** Original Rotline metric prop in the world painter, not a UI icon
 * stamped on pavement. Each elevation is a closed piece, so the upper
 * meter never paints a blank rectangle over the pedestal or hose. */
export function paintFuelPump(c:CanvasRenderingContext2D,s:FuelStation,xy:Project,_box:Box,k:number,empty:boolean){
 const {x,y}=s,pt=(a:number,b:number,h=0)=>xy(x+a,y+b,h)
 function poly(fill:string,edge:string,...p:number[][]){
  c.beginPath();for(const q of p)c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=fill;c.fill()
  if(edge){c.strokeStyle=edge;c.lineWidth=Math.max(.6,k*.018);c.stroke()}
 }
 function line(a:number[],b:number[],fill:string,width:number){c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=fill;c.lineWidth=Math.max(.65,width);c.stroke()}
 const [u,v]=pt(0,0),ink='#35453f'
 const sides=[{a:-1,b:0,u:0,v:1},{a:1,b:0,u:0,v:1},{a:0,b:-1,u:1,v:0},{a:0,b:1,u:1,v:0}]
 const near=sides.filter(d=>pt(d.a,d.b)[1]>v+.001).sort((a,b)=>pt(a.a,a.b)[1]-pt(b.a,b.b)[1])
 function prism(b:number,d:number,z:number,h:number,top:string,light:string,dark:string){
  for(const face of near){
   const n=face.a?b:d,half=face.a?d:b
   const F=(t:number,height:number)=>pt(face.a*n+face.u*t,face.b*n+face.v*t,height)
   poly(face.a?light:dark,ink,F(-half,z),F(half,z),F(half,h),F(-half,h))
  }
  poly(top,ink,pt(-b,-d,h),pt(b,-d,h),pt(b,d,h),pt(-b,d,h))
 }
 c.save();c.lineJoin='round';c.lineCap='round'
 c.fillStyle='#1b2c2c88';c.beginPath();c.ellipse(u+k*.18,v+k*.10,k*.72,k*.26,0,0,Math.PI*2);c.fill()
 prism(.47,.32,0,.07,'#b1a78c','#686c61','#808174')
 // A worn curb safety stripe on the visible island rim.
 for(const face of near){
  const n=face.a?.469:.319,t=face.a?.27:.42
  const A=(a:number,h:number)=>pt(face.a*n+face.u*a,face.b*n+face.v*a,h)
  line(A(-t,.05),A(t,.05),'#ab935e',k*.04)
 }
 prism(.21,.16,.07,.30,'#71766e','#4c5751','#56675b')
 prism(.27,.20,.30,1.10,'#b5ab91','#c4b798','#8f8871')
 prism(.28,.21,1.10,1.34,empty?'#756c57':'#ad7455',empty?'#736f60':'#ab654d',empty?'#625d50':'#815343')
 prism(.30,.23,1.34,1.39,'#c7b997','#7d7763','#998d75')
 for(const face of near){
  const n=face.a?.274:.204,width=face.a?.155:.205
  const F=(t:number,h:number)=>pt(face.a*n+face.u*t,face.b*n+face.v*t,h)
  poly('#263d38',ink,F(-width,.76),F(width,.76),F(width,1.07),F(-width,1.07))
  poly('#a2ac96','',F(-width*.85,.89),F(width*.85,.89),F(width*.85,1.02),F(-width*.85,1.02))
  for(let i=0;i<3;i++)line(F(-width*.55+i*width*.54,.91),F(-width*.55+i*width*.54,.99),'#354a43',k*.029)
  line(F(-width*.8,.805),F(width*.8,.805),empty?'#7a8070':'#d8b774',k*.042)
  poly('#42615b',ink,F(-width,.40),F(width,.40),F(width,.67),F(-width,.67))
  const [mx,my]=F(0,.53);c.font='bold '+Math.max(6,Math.round(k*.19))+'px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#e7dbc1';c.fillText(s.kinds.petrol&&s.kinds.diesel?'БД':s.kinds.petrol?'Б':'Д',mx,my)
 }
 // Hose hangs along the more front-facing metal side, with dark handle.
 const face=near.at(-1)
 if(face){
  const n=face.a?.280:.210,width=face.a?.16:.21
  const F=(a:number,h:number)=>pt(face.a*n+face.u*a,face.b*n+face.v*a,h)
  const a=F(width*.8,.79),b=F(width*1.26,.25),d=F(width*1.65,.69),e=F(width*1.36,.94)
  c.beginPath();c.moveTo(a[0],a[1]);c.bezierCurveTo(b[0],b[1],d[0],b[1],d[0],d[1]);c.lineTo(e[0],e[1]);c.strokeStyle='#273735';c.lineWidth=Math.max(1,k*.07);c.stroke()
  line(e,F(width*1.30,.85),'#6f7770',k*.10)
 }
 c.restore()
}
