/** Offline audition of the original ambience source textures and targets.
 * This is not a recorded game/Chrome mix and uses no external sound. */
import {writeFileSync} from 'node:fs'
import {ambientSamples,ambientSampleRate as rate,ambientTargets,ambienceGain} from '../sound/ambient-model.ts'
const wet={precip:.85,snow:false,windX:.62,windY:.3},dry={...wet,precip:0}
const state=(terrain,weather,cover='outside',leak=0,shore=0)=>({terrain,weather,cover,leak,shore,night:0,angle:0})
const segments=[
 {s:state('town',{...dry,windX:.29}),seconds:4,name:'quiet town'},
 {s:state('fields',dry),seconds:4,name:'open grassland'},
 {s:state('forest',dry),seconds:4,name:'leaf canopy'},
 {s:state('coast',dry,'outside',0,1),seconds:4,name:'near water'},
 {s:state('polar',{...wet,precip:.45,snow:true}),seconds:4,name:'snowy wind'},
 {s:state('forest',wet),seconds:5,name:'rain outdoors'},
 {s:state('forest',wet,'room'),seconds:5,name:'rain on roof'},
 {s:state('forest',wet,'room',.65),seconds:3,name:'open door'}
]
const cache=new Map(),length=segments.reduce((n,x)=>n+x.seconds,0)*rate
const left=new Float32Array(length),right=new Float32Array(length)
const volume=ambienceGain({volume:70,muted:false}),blend=Math.floor(rate*.35)
function filter(cut){
 // Standard low-pass biquad approximation for offline listening only.
 const w=2*Math.PI*Math.min(cut,rate*.48)/rate,cos=Math.cos(w),alpha=Math.sin(w)/(2*.55)
 const a0=1+alpha,b0=(1-cos)/(2*a0),b1=(1-cos)/a0,b2=b0,a1=-2*cos/a0,a2=(1-alpha)/a0
 let x1=0,x2=0,y1=0,y2=0
 return x=>{const y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=x;y2=y1;y1=y;return y}
}
let offset=0
for(const segment of segments){
 const n=segment.seconds*rate
 const l=new Float32Array(n),r=new Float32Array(n)
 for(const [index,layer] of ambientTargets(segment.s).entries()){
  if(layer.gain<.003)continue
  if(!cache.has(layer.kind))cache.set(layer.kind,ambientSamples(layer.kind))
  const a=cache.get(layer.kind),lowpass=filter(layer.cut),phase=Math.floor((index+1)*.71*rate)
  const lg=Math.cos((layer.pan+1)*Math.PI/4)*layer.gain*volume,rg=Math.sin((layer.pan+1)*Math.PI/4)*layer.gain*volume
  for(let i=0;i<n;i++){
   const x=lowpass(a[(offset+i+phase)%a.length]);l[i]+=x*lg;r[i]+=x*rg
  }
 }
 for(let i=0;i<n;i++){
  const g=Math.min(1,i/blend,(n-i-1)/blend)
  left[offset+i]=l[i]*g;right[offset+i]=r[i]*g
 }
 console.log((offset/rate).toFixed(0)+'–'+((offset+n)/rate).toFixed(0)+'s '+segment.name)
 offset+=n
}
let peak=0,sum=0
const wav=Buffer.alloc(44+length*4)
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22)
wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*4,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(length*4,40)
for(let i=0;i<length;i++){
 for(const [j,x] of [left[i],right[i]].entries()){
  peak=Math.max(peak,Math.abs(x));sum+=x*x
  wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,x))*32767),44+i*4+j*2)
 }
}
writeFileSync(process.argv[2]??'ambience-preview.wav',wav)
console.log('Offline preview · peak '+peak.toFixed(3)+' · RMS '+Math.sqrt(sum/(length*2)).toFixed(3)+' · '+(length/rate)+'s')
