import {solarL as L,solarB as B,solarHeight, type SolarLook} from './solar-panel-state.ts'
import type {GroundItem} from './model.ts'
/** Native sober blue-grey glass, light metal edge and grounded folding legs.
 * Actual dirt/snow bands change the surface; the block is shown only when
 * genuinely attached. Details stay in world coordinates through camera turns. */
export const solarArtBounds={halfLength:L+.05,halfWidth:B+.05,height:solarHeight}
export function paintSolarPanel(c:CanvasRenderingContext2D,v:GroundItem&{solar:SolarLook},xy:(x:number,y:number,h?:number)=>number[]){
 const a=v.solar,cs=Math.cos(a.yaw),sn=Math.sin(a.yaw),pt=(x:number,y:number,z=0)=>xy(v.x+x*cs-y*sn,v.y+x*sn+y*cs,z),h=(y:number)=>.40+(y+B)*.37/(2*B)
 const poly=(ps:number[][],fill:string,stroke='#29383c',sw=.9)=>{c.beginPath();ps.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill();if(sw){c.strokeStyle=stroke;c.lineWidth=sw;c.stroke()}}
 const line=(p:number[],q:number[],stroke:string,width:number)=>{c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
 c.save();c.lineJoin='round';c.lineCap='round'
 poly([pt(-L,-B),pt(L,-B),pt(L,B),pt(-L,B)],'#151e1c44','#151e1c44',0)
 for(const x of [-L+.12,L-.12]){line(pt(x,-B+.07,.04),pt(x,-B+.07,h(-B+.07)), '#495654',2.2);line(pt(x,B-.07,.035),pt(x,B-.07,h(B-.07)), '#52605b',2.4);line(pt(x,-B+.07,.08),pt(x,B-.07,h(B-.07)-.08),'#68776d',1.45)}
 if(a.connected){const x=-L+.26,y=.19,bx=.19,by=.135;poly([pt(x-bx,y-by,.28),pt(x+bx,y-by,.28),pt(x+bx,y-by),pt(x-bx,y-by)],'#4c5c50');poly([pt(x+bx,y-by,.28),pt(x+bx,y+by,.28),pt(x+bx,y+by),pt(x+bx,y-by)],'#35483e');poly([pt(x-bx,y-by,.28),pt(x+bx,y-by,.28),pt(x+bx,y+by,.28),pt(x-bx,y+by,.28)],'#738471');line(pt(x,y,.29),pt(x,.32,h(.32)-.04),'#253530',1.3)}
 poly([pt(-L,-B,h(-B)),pt(L,-B,h(-B)),pt(L,-B,h(-B)-.035),pt(-L,-B,h(-B)-.035)],'#687971')
 poly([pt(L,-B,h(-B)),pt(L,B,h(B)),pt(L,B,h(B)-.035),pt(L,-B,h(-B)-.035)],'#50605a')
 poly([pt(-L,-B,h(-B)),pt(L,-B,h(-B)),pt(L,B,h(B)),pt(-L,B,h(B))],'#899d99')
 const dx=(2*L-.12)/6,dy=(2*B-.11)/4
 for(let row=0;row<4;row++)for(let col=0;col<6;col++){const x=-L+.06+col*dx,y=-B+.055+row*dy,xx=x+dx-.012,yy=y+dy-.012,delta=(row+col)%3,colour=['#284953','#315663','#2c4f60'][delta];poly([pt(x,y,h(y)+.007),pt(xx,y,h(y)+.007),pt(xx,yy,h(yy)+.007),pt(x,yy,h(yy)+.007)],colour,'#1d303d',.45);line(pt(x+.03,y+.016,h(y+.016)+.012),pt(xx-.025,y+.016,h(y+.016)+.012),'#798f9c88',.55)}
 for(let i=0;i<Math.min(10,a.dirt);i++){const x=((i*43)%109)/109*(2*L-.2)-L+.1,y=((i*31)%73)/73*(2*B-.16)-B+.08;poly([pt(x-.025,y,h(y)+.025),pt(x+.07,y-.02,h(y-.02)+.025),pt(x+.04,y+.045,h(y+.045)+.025),pt(x-.05,y+.03,h(y+.03)+.025)],'#8d7e5d99','#746c4c',.4)}
 for(let i=0;i<a.snow;i++){const y=-B+i/10*2*B,yy=y+2*B/10;poly([pt(-L+.04,y,h(y)+.027),pt(L-.04,y,h(y)+.027),pt(L-.04,yy,h(yy)+.027),pt(-L+.04,yy,h(yy)+.027)],'#c0d0d5df','#aabfc4',.4)}
 c.restore()
}
