import type {Profile} from './catalog.ts'
import {outfit} from './catalog.ts'
import {paintPerson} from './rig.ts'

/** In-game non-verbal voice cue. A few breath harmonics and an exhale, not a recording. */
export function voice(ac:AudioContext,index:number,volume=.05){
 const start=ac.currentTime
 const base=[113,155,205,128][index]
 for(let i=1;i<=9;i++){
  const osc=ac.createOscillator(),gain=ac.createGain()
  const t=start+i*.0008
  const peak=volume*(i===4?.72:i===1?.92:1.15/i)
  osc.frequency.setValueAtTime(base*i*.92,t)
  osc.frequency.linearRampToValueAtTime(base*i,t+.048)
  osc.frequency.exponentialRampToValueAtTime(base*i*.77,t+.23)
  gain.gain.setValueAtTime(0,t)
  gain.gain.linearRampToValueAtTime(peak,t+.043)
  gain.gain.exponentialRampToValueAtTime(.00001,t+.26)
  if(index===3&&i>=5)osc.type='triangle'
  osc.connect(gain);gain.connect(ac.destination);osc.start(t);osc.stop(t+.28)
 }
}
export function booth(canvas:HTMLCanvasElement,p:Profile,turn:number,pose:number,time:number){
 const c=canvas.getContext('2d')!,{width,height}=canvas
 const cx=width/2,cy=height*.81
 c.clearRect(0,0,width,height)
 c.save()
 const grid=(x:number,y:number)=>{
  c.moveTo(x,y);c.lineTo(x+width,y+width*.48)
  c.moveTo(x,y);c.lineTo(x+width,y-width*.48)
 }
 c.beginPath()
 for(let n=0;n<10;n++)grid(0,height*.66+n*55)
 c.strokeStyle='#e3f2d51a';c.lineWidth=1.5;c.stroke()
 const glow=c.createRadialGradient(cx,cy,32,cx,cy,299)
 glow.addColorStop(0,'#1c3238eb');glow.addColorStop(.59,'#162a2dac');glow.addColorStop(1,'#19353912')
 c.fillStyle=glow
 c.beginPath();c.ellipse(cx,cy,276,88,0,0,Math.PI*2);c.fill()
 c.lineWidth=2;c.strokeStyle='#d2e7c171';c.stroke()
 c.beginPath();c.ellipse(cx,cy,221,69,0,0,Math.PI*2);c.strokeStyle='#c2dfb14a';c.stroke()
 for(let i=0;i<8;i++){
  const angle=i*Math.PI/4
  c.strokeStyle=i===turn?'#ffc372':'#96b6a7'
  c.lineWidth=i===turn?12:4
  c.beginPath();c.moveTo(cx+228*Math.sin(angle),cy+72*Math.cos(angle))
  c.lineTo(cx+265*Math.sin(angle),cy+85*Math.cos(angle));c.stroke()
 }
 c.translate(cx-21,cy-2);c.scale(1,.245)
 const shadow=c.createRadialGradient(0,0,26,0,0,177)
 shadow.addColorStop(0,'#0c191eca');shadow.addColorStop(1,'#16242700')
 c.fillStyle=shadow;c.fillRect(-180,-180,360,360)
 c.restore()
 const gear=outfit(p.look)
 if(p.role==='courier')gear.waist='carry_03'
 paintPerson(c,cx,cy,492,p.look,gear,{turn,time,walk:pose===1?1:0,crouch:pose===2?1:0,
  step:time/.84%1,hold:pose===3?'power_05':undefined})
}
