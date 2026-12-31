import type {XY} from '../worldgen/spatial.ts'
type XYProject=(x:number,y:number,h?:number)=>number[]
type Box=(x:number,y:number,b:number,d:number,h:number,top:string,l:string,r:string)=>void
/** Installed machine uses the same native metric projection as cabinets and
 * vehicles, not the inventory icon. The portable frame stays rooted at the
 * authoritative point; only a status light changes while running. */
export function paintInstalledGenerator(c:CanvasRenderingContext2D,p:XY,xy:XYProject,box:Box,k:number,running:boolean,t:number){
 const {x,y}=p,pt=(a:number,b:number,h=0)=>xy(x+a,y+b,h)
 function poly(colour:string,...vertices:number[][]){c.beginPath();for(const q of vertices)c.lineTo(q[0],q[1]);c.closePath();c.fillStyle=colour;c.fill()}
 function line(a:number[],b:number[],colour:string,width:number){c.strokeStyle=colour;c.lineWidth=Math.max(.65,width);c.lineCap='round';c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke()}
 const [u,v]=pt(0,0);c.save();c.fillStyle='#182a2c74';c.beginPath();c.ellipse(u+k*.22,v+k*.08,k*.88,k*.38,.1,0,Math.PI*2);c.fill()
 box(x,y,.53,.39,.09,'#444a41','#2d3634','#293936')
 box(x-.12,y,.30,.29,.45,'#858374','#646d63','#4b5c55')
 box(x+.25,y,.18,.27,.39,'#9b8b68','#796c51','#5a5844')
 box(x-.12,y,.34,.30,.64,'#ac9565','#776a51','#5f5944')
 box(x+.26,y,.18,.24,.31,'#536261','#394a47','#34413f')
 const [mx,my]=pt(.43,.10,.26);c.fillStyle='#283936';c.beginPath();c.arc(mx,my,Math.max(1.3,k*.14),0,Math.PI*2);c.fill();c.strokeStyle='#92a099';c.lineWidth=Math.max(.65,k*.035);c.stroke()
 // In the native camera plane, a dark outer cradle and crossbars remain
 // legible from either side. Vent faces and tank cap distinguish equipment.
 for(const a of [-.54,.54])for(const b of [-.40,.40])line(pt(a,b,.08),pt(a,b,.69),'#293b39',k*.095)
 for(const a of [-.54,.54])line(pt(a,-.40,.69),pt(a,.40,.69),'#334641',k*.10)
 for(const b of [-.40,.40])line(pt(-.54,b,.69),pt(.54,b,.69),'#647168',k*.095)
 poly('#454f44',pt(-.37,-.29,.65),pt(-.10,-.29,.65),pt(-.10,-.03,.65),pt(-.37,-.03,.65));poly('#c7ad78',pt(-.32,-.24,.655),pt(-.15,-.24,.655),pt(-.15,-.08,.655),pt(-.32,-.08,.655))
 for(const side of [-.31,.31])for(let n=0;n<3;n++)line(pt(-.34+n*.125,side,.24),pt(-.34+n*.125,side,.40),'#39473f',k*.055)
 const blink=running&&(Math.floor(t/12)%2===0),[a,b]=pt(.33,.31,.48);c.fillStyle=running?(blink?'#bde6a7':'#6d9d6d'):'#74695a';c.beginPath();c.arc(a,b,Math.max(1,k*.075),0,Math.PI*2);c.fill();c.restore()
}
