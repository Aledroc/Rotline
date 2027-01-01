/** Original procedural, non-musical foley. No external recordings/assets.
 * Short independent mono noise/resonance layers are generated on demand. */
type Layer={at:number,len:number,freq:number,amp:number,tone:number,cut:number,grit?:number,glide?:number,decay?:number}
const burst=(at:number,len:number,freq:number,amp:number,tone:number,cut:number,grit=0,glide=-.3,decay=5):Layer=>({at,len,freq,amp,tone,cut,grit,glide,decay})
export const foley={
 step:[burst(0,.15,100,.45,.48,650,.24),burst(.045,.095,210,.16,.08,1600,.7)],
 stepGrass:[burst(0,.16,99,.29,.45,540,.1),burst(.026,.16,420,.29,.04,3800,.6),burst(.077,.085,600,.18,.01,5200,.82)],
 stepRoad:[burst(0,.10,115,.45,.44,1100,.22),burst(.006,.055,680,.24,.15,4800,.8),burst(.05,.085,380,.16,.1,2200,.65)],
 stepTile:[burst(0,.075,145,.48,.54,1700,.1),burst(.006,.033,1350,.23,.55,8400,.6),burst(.055,.085,240,.15,.46,1200,.2)],
 stepWood:[burst(0,.19,80,.48,.72,570,.15),burst(.013,.08,390,.25,.5,2800,.24),burst(.07,.10,270,.1,.56,900,.03,.35)],
 stepGravel:[burst(0,.11,122,.35,.3,1250,.3),...Array.from({length:5},(_,i)=>burst(i*.024,.052,540+i*90,.21,.08,5600,.87))],
 stepSnow:[burst(0,.15,89,.25,.3,430,.1),...Array.from({length:4},(_,i)=>burst(.015+i*.032,.075,850+i*120,.22,.02,6600,.9))],
 rustle:[burst(0,.11,190,.25,.05,1600,.65),burst(.07,.17,280,.22,.03,4200,.8),burst(.20,.08,130,.13,.06,1100,.3)],
 stitch:[burst(0,.08,490,.12,.17,3400,.69),burst(.10,.09,220,.19,.04,1700,.6),burst(.20,.06,650,.12,.3,5100,.55),burst(.29,.09,190,.16,.08,1700,.7)],
 pickup:[burst(0,.10,200,.22,.12,1800,.5),burst(.08,.11,790,.19,.21,3800,.6)],
 drop:[burst(0,.14,81,.53,.58,670,.18),burst(.013,.075,410,.25,.23,3000,.61),burst(.085,.075,150,.13,.41,780,.4)],
 rummage:[burst(0,.15,180,.23,.03,2300,.6),burst(.10,.16,460,.27,.12,3700,.8),burst(.21,.14,160,.19,.1,1600,.5),burst(.32,.08,800,.15,.29,4300,.6)],
 latch:[burst(0,.045,1170,.47,.45,6800,.8),burst(.07,.10,470,.32,.58,3300,.4)],
 lock:[burst(0,.055,2100,.32,.34,7900,.7),burst(.075,.04,1100,.27,.49,5800,.7),burst(.135,.12,480,.31,.64,3300,.4)],
 doorOpen:[burst(0,.10,450,.35,.4,2500,.26),burst(.05,.34,190,.37,.57,1050,.24,.70,2.2),burst(.34,.08,830,.28,.5,5300,.4)],
 doorClose:[burst(0,.13,130,.28,.6,1000,.2),burst(.12,.18,83,.65,.6,960,.21),burst(.128,.07,720,.37,.41,4500,.6)],
 windowOpen:[burst(0,.25,415,.26,.57,2700,.32,.7,2.2),burst(.21,.08,1480,.29,.5,7100,.6)],
 windowClose:[burst(0,.17,550,.21,.55,3100,.4,-.14,2.7),burst(.14,.08,1170,.39,.45,6400,.61),burst(.18,.12,155,.25,.54,1100,.2)],
 board:[burst(0,.12,145,.57,.53,1600,.28),burst(.012,.06,920,.28,.30,6200,.6),burst(.16,.11,157,.48,.5,1500,.28),burst(.174,.05,870,.24,.26,5700,.57),burst(.31,.14,133,.48,.53,1900,.3)],
 woodPull:[burst(0,.25,190,.35,.51,1800,.46,.60,2.3),burst(.21,.16,105,.46,.5,900,.28),burst(.245,.085,1360,.28,.24,4200,.7)],
 tool:[burst(0,.11,950,.48,.65,6200,.5),burst(.10,.09,1320,.31,.54,6500,.51),burst(.22,.13,580,.35,.52,3600,.4)],
 electrical:[burst(0,.05,2100,.22,.52,7800,.58),burst(.07,.08,830,.27,.36,3900,.5),burst(.18,.12,1160,.26,.52,5300,.55)],
 water:[burst(0,.09,310,.28,.25,1800,.4,.4),burst(.05,.23,510,.36,.25,1600,.57,.3,2.7),burst(.20,.10,670,.20,.31,2400,.52)],
 boil:[...Array.from({length:7},(_,i)=>burst(i*.049,.105,230+i*54,.15,.39,1800,.45,.54,3.8)),burst(.04,.31,200,.19,.03,2100,.68,.13,2.2)],
 cook:[burst(0,.32,210,.28,.01,5200,.89,.06,2.8),burst(.13,.22,480,.22,.45,2800,.35,-.3,3),burst(.28,.11,710,.18,.38,3400,.45)],
 eat:[burst(0,.11,170,.28,.14,1200,.51),burst(.10,.10,390,.22,.09,3200,.65),burst(.21,.11,138,.19,.29,950,.22)],
 heal:[burst(0,.12,540,.17,.12,4700,.7),burst(.09,.17,180,.27,.07,2300,.64),burst(.22,.12,320,.13,.16,1800,.55)],
 paper:[burst(0,.12,620,.20,.08,3700,.82),burst(.12,.13,410,.22,.08,2500,.72)],
 tyrePuncture:[burst(0,.045,115,.56,.27,1300,.75),burst(.03,.29,980,.28,.01,4200,.79,-.08,2.1)],
 suspension:[burst(0,.15,90,.52,.65,650,.26),burst(.041,.12,305,.27,.39,2100,.48),burst(.1,.085,132,.18,.55,820,.2)],
 motor:[burst(0,.26,85,.54,.71,1250,.24,.45,2.7),burst(.09,.18,147,.29,.55,900,.31,.20,3)],
 motorStart:[burst(0,.16,66,.42,.67,1050,.32,.45,3),burst(.12,.16,89,.48,.68,1300,.3,.28,2.8),burst(.27,.29,112,.46,.74,1050,.23,.26,2.7)],
 motorStall:[burst(0,.21,107,.40,.71,790,.38,-.63,3.0),burst(.075,.14,51,.37,.56,660,.40,-.4,3),burst(.19,.43,235,.15,.02,2600,.77,-.23,2.5)],
 motorStop:[burst(0,.32,115,.48,.71,780,.25,-.68,3.4),burst(.21,.13,79,.14,.56,480,.26,-.30,4)],
 fuel:[burst(0,.09,920,.24,.42,3800,.55),burst(.10,.30,270,.24,.22,1100,.45,.26,2.3)],
 hit:[burst(0,.18,145,.58,.55,780,.21),burst(.025,.075,450,.29,.2,2600,.51)],
 hurt:[burst(0,.29,152,.39,.51,650,.38,-.3,3.1),burst(.03,.13,290,.18,.27,1300,.55)],
 bash:[burst(0,.19,82,.57,.62,770,.27),burst(.017,.09,330,.31,.41,2300,.55),burst(.085,.12,115,.16,.58,610,.23)],
 fall:[burst(0,.23,72,.58,.65,660,.19),burst(.055,.11,220,.21,.18,1700,.55)],
 zstep:[burst(0,.16,88,.38,.53,610,.25),burst(.045,.14,180,.20,.04,1600,.52)],
 zdrag:[burst(0,.27,120,.27,.25,940,.48,-.22,2.4),burst(.11,.12,350,.18,.10,2200,.72)],
 zgroan:[],zcall:[],zbreath:[],
 shot:[burst(0,.40,108,.78,.62,8100,.68,-.46,8),burst(.012,.22,190,.46,.64,1800,.26,-.30,5),burst(.17,.18,96,.18,.15,900,.25,-.3,5)],
 radio:[burst(0,.05,1420,.31,.61,3800,.54),burst(.11,.19,950,.20,.13,3100,.68),burst(.31,.045,1710,.27,.64,4900,.4)],
 crack:[burst(0,.14,430,.51,.38,4900,.72),burst(.06,.13,210,.28,.22,2000,.56),burst(.16,.085,1350,.17,.24,5300,.62)],
 glass:[burst(0,.12,2400,.56,.45,9500,.9),...Array.from({length:6},(_,i)=>burst(.06+i*.052,.09,1570+i*330,.18,.26,8500,.85))],
 scrape:[burst(0,.42,205,.36,.38,1800,.54,-.27,2.3),burst(.22,.16,380,.17,.16,2600,.64)]
} satisfies Record<string,Layer[]>
export type FoleyKind=keyof typeof foley
export const foleyKinds=Object.keys(foley) as FoleyKind[]
const prng=(seed:number)=>()=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/2147483648-1}
function envelope(t:number,attack=.025,release=.16){return Math.min(1,t/attack,Math.max(0,1-t)/release)}
function organic(kind:'zgroan'|'zcall'|'zbreath',variant:number,rate:number){
 // Inhuman rough breath and formant-like resonances, not copied vocal samples
 // or melodic notes. Short irregular glottal bursts with soft noise frication.
 const length=kind==='zcall'?.92:kind==='zbreath'?.42:.68,r=prng(1831+variant*983),data=new Float32Array(Math.ceil(length*rate))
 let phase=0,slow=0,band1=0,band2=0,base=(kind==='zcall'?142:kind==='zbreath'?67:90)*(1+.12*r())
 let jitter=0,low=0,mid=0
 const a=(f:number)=>1-Math.exp(-2*Math.PI*f/rate)
 const a0=a(230),a1=a(760),a2=a(2150)
 for(let i=0;i<data.length;i++){
  const t=i/data.length,noise=r();slow+=.001*(noise-slow);jitter+=.006*(noise-jitter)
  phase+=2*Math.PI*base*(.9+.20*Math.sin(t*7.7+variant)+.16*jitter)*(kind==='zcall'?1+.36*Math.sin(t*Math.PI):1-.24*t)/rate
  const pulse=Math.tanh(2.4*(Math.sin(phase)+.45*Math.sin(phase*2.013)+.21*Math.sin(phase*3.1)))*(kind==='zbreath'?.16:.52)
  low+=a0*(pulse+noise*.48-low);mid+=a1*(pulse+noise*.55-mid);band1+=a2*(pulse+noise*.7-band1)
  const rough=(mid-low)*.95+(band1-mid)*.75
  band2+=a1*(rough-band2)
  const breath=(kind==='zbreath'? .72:.28)*(noise-band1)
  data[i]=envelope(t,.09,.22)*(kind==='zcall'?.64:.44)*(low*.95+band2*.68+rough*.4+breath)*(1+.16*Math.sin(t*17)+.18*slow)
 }
 return data
}
export function renderFoley(kind:FoleyKind,variant:number,rate:number){
 if(kind==='zgroan'||kind==='zcall'||kind==='zbreath')return organic(kind,variant,rate)
 const parts=foley[kind],duration=Math.max(...parts.map(p=>p.at+p.len))+.012,out=new Float32Array(Math.ceil(rate*duration)),r=prng(4147+variant*823+kind.length*617)
 for(const p of parts){
  const offset=Math.max(0,Math.floor((p.at+(p.at? r()*.006:0))*rate)),span=Math.floor(p.len*rate),pitch=p.freq*(1+.07*r()),amp=p.amp*(1+.10*r()),alpha=1-Math.exp(-2*Math.PI*Math.min(p.cut,rate*.44)/rate),beta=1-Math.exp(-2*Math.PI*Math.min(p.cut*.21,rate*.17)/rate)
  let phase=0,low=0,slow=0
  for(let i=0;i<span&&i+offset<out.length;i++){
   const t=i/span,n=r();low+=alpha*(n-low);slow+=beta*(n-slow)
   phase+=2*Math.PI*pitch*Math.max(.2,1+(p.glide??0)*t)/rate
   const body=p.tone*(Math.sin(phase)+.16*Math.sin(phase*2.013)),noise=low*(1-(p.grit??0)*.35)+(low-slow)*(p.grit??0)
   out[i+offset]+=amp*envelope(t,.035,.15)*Math.exp(-t*(p.decay??5))*(body+noise*(1-p.tone*.48))
  }
 }
 // Finite headroom for several overlapping taps, never clip a sample.
 let peak=0;for(const x of out)peak=Math.max(peak,Math.abs(x));if(peak>.86)for(let i=0;i<out.length;i++)out[i]*=.86/peak
 return out
}
