import {stereo,type Cue} from './events.ts'
import {dist,visible,type World} from '../sim.ts'
import {renderFoley,foley,type FoleyKind} from './foley.ts'
import {groundStep} from './surface-sfx.ts'

/** Semantic dispatch keeps the existing authoritative noise/event transport.
 * Unrecognised item actions still have cloth/handling rather than silence. */
export function texture(e:Cue):FoleyKind{
 const action=e.action
 if(action?.startsWith('road-refuel:'))return 'fuel'
 if(e.type==='push'||e.type==='grasp')return 'hit'
 if(e.type==='bash')return 'bash'
 if(e.type==='fall')return 'fall'
 if(e.type==='call')return 'zcall'
 if(e.type==='breath')return 'zbreath'
 if(e.type==='noise')return 'tool'
 if(e.type==='gate')return 'doorClose'
 if(e.type==='shuffle')return 'zdrag'
 if(e.type==='attack')return 'zgroan'
 if(Object.hasOwn(foley,e.type)&&e.type!=='use')return e.type as FoleyKind
 switch(action){
  case 'open':return 'doorOpen'
  case 'close':return 'doorClose'
  case 'unlock':case 'install-door-bolt':return 'lock'
  case 'window-open':case 'window':return 'windowOpen'
  case 'window-close':return 'windowClose'
  case 'clearGlass':case 'smash':return 'glass'
  case 'board-window':case 'construct-crate':case 'construct-shelf':return 'board'
  case 'remove-window-boards':case 'remove-shelf':return 'woodPull'
  case 'force':return 'scrape'
  case 'vehicle-enter':case 'vehicle-exit':case 'shut':case 'Unseal':return 'latch'
  case 'pack-ration':case 'Search':case 'take':return 'rummage'
  case 'MoveItem':case 'Retrieve':case 'TakeAll':case 'Split':case 'Combine':case 'equip':case 'wear':case 'haul':return 'pickup'
  case 'Drop':case 'place':case 'drop':case 'drag':case 'deliver':case 'throw':return 'drop'
  case 'sew':case 'curtain':return 'stitch'
  case 'mend':return 'rustle'
  case 'boil':return 'boil'
  case 'cook':case 'cookTool':case 'bake':case 'season':return 'cook'
  case 'eat':return 'eat'
  case 'rest':case 'sleep':case 'screen':return 'rustle'
  case 'settle':return 'paper'
  case 'drink':case 'Pour':case 'Refill':case 'brew':case 'mix':case 'fill':case 'clean':
  case 'wash':case 'filter':case 'irrigate':case 'rehydrate':case 'coolWound':case 'clinic-water':return 'water'
  case 'dress':case 'wipe':case 'patch':case 'splint':case 'compress':case 'pain':case 'fever':case 'burn':case 'cleanTool':case 'clinic-dressing':case 'treat':case 'help':case 'self':case 'pressure':case 'stabilize':case 'clinic-open':case 'clinic':case 'neighbour':return 'heal'
  case 'Dismantle':case 'dismantle':case 'Salvage':return 'crack'
  case 'road-diagnose-measure':case 'van-measure':case 'van-cooling':case 'install':case 'service':case 'repair':case 'brace':case 'fasten':case 'glaze':case 'generator-maintain':case 'generator-service':case 'generator-remove':case 'till':case 'pry':case 'tow':case 'measure':case 'wipeTool':return 'tool'
  case 'connect':case 'wire':case 'supplyCharge':case 'light':case 'stove-start':case 'ignite':case 'alarm':return 'electrical'
  case 'road-diagnose-start':case 'road-diagnose-cooling':case 'road-diagnose-oil':case 'road-diagnose-body':case 'van-inspect':return 'latch'
  case 'receive':case 'transmit':case 'diagnose':case 'clinic-talk':case 'whistle':case 'listen':case 'signal':case 'medic':return 'radio'
  case 'insulate':case 'cool':case 'stove-stop':case 'chill':case 'coolRoom':case 'chamber':case 'load':case 'opener':case 'openCan':case 'Load':return 'latch'
  case 'refuel':return 'fuel'
  case 'boost':case 'generator-start':return 'motorStart'
  case 'generator-stop':return 'motorStop'
  case 'read':case 'record':case 'Trade':case 'TradeBasket':case 'barter':case 'remember':case 'mark':case 'compass':case 'time':case 'spot':return 'paper'
  case 'up':case 'down':case 'climb':return 'stepWood'
  case 'sow':case 'fertilize':case 'dry':case 'shelter':case 'release':return 'rustle'
  case 'fish':return 'water'
  case 'flare':case 'smoke':return 'electrical'
  case 'strike':return 'hit'
  case 'play':return 'pickup'
  default:return action?'rustle':'latch'
 }
}
/** First-observation audio parameters. A delayed reliable cue must not
 * query a later presentation world, listener position, or door state. */
export type PreparedContact={distance:number,radius:number,dx:number,dy:number,kind:FoleyKind,clear:boolean}
const duplicateContact=(e:Cue)=>e.type==='use'&&(e.action==='smash'||e.action==='signal')
function contactDistance(w:World,id:string,e:Cue){
 const p=w.players[id],distance=e.cost??dist(p,e),radius=e.radius??(e.type==='shot'?110:40)
 return {p,distance,radius}
}
export function prepareContact(w:World,id:string,e:Cue):PreparedContact|undefined{
 const {p,distance,radius}=contactDistance(w,id,e)
 if(radius<=0||distance>radius||duplicateContact(e))return
 return {distance,radius,dx:e.x-p.x,dy:e.y-p.y,kind:e.type==='step'&&!e.action?groundStep(w,e):texture(e),clear:!e.indirect&&(distance<.1||visible(w,p,e,false))}
}
export function samples(kind:FoleyKind,variant:number,rate:number){return renderFoley(kind,variant,rate)}
export const contactCacheLimit=72,contactVoiceBudget=24
function priority(kind:FoleyKind){return ['shot','hurt','glass','zcall','bash','motorStart'].includes(kind)?3:['step','stepGrass','stepRoad','stepTile','stepWood','stepGravel','stepSnow','zstep','zdrag','zgroan','rustle'].includes(kind)?0:1}
export function contacts(ac:AudioContext,maxVoices=contactVoiceBudget){
 const budget=Math.max(1,Math.min(contactVoiceBudget,maxVoices)),cache=new Map<string,AudioBuffer>(),last=new Map<FoleyKind,number>()
 const bus=ac.createDynamicsCompressor();bus.threshold.value=-16;bus.knee.value=12;bus.ratio.value=5;bus.attack.value=.004;bus.release.value=.13
 const master=ac.createGain();master.gain.value=.78;bus.connect(master).connect(ac.destination)
 type Voice={source:AudioBufferSourceNode,gain:GainNode,pan:StereoPannerNode,filter?:BiquadFilterNode,priority:number}
 const voices=new Set<Voice>();let closed=false
 const dispose=(v:Voice,stop=false)=>{if(!voices.delete(v))return;if(stop)try{v.source.stop()}catch{}v.source.disconnect();v.gain.disconnect();v.pan.disconnect();v.filter?.disconnect()}
 function play(w:World,id:string,angle:number,e:Cue){
  const {p,distance,radius}=contactDistance(w,id,e)
  if(closed||radius<=0||distance>radius||ac.state!=='running'||duplicateContact(e))return
  const kind=e.type==='step'&&!e.action?groundStep(w,e):texture(e)
  playContact(e,angle,{distance,radius,dx:e.x-p.x,dy:e.y-p.y,kind},()=>!e.indirect&&(distance<.1||visible(w,p,e,false)))
 }
 function playPrepared(e:Cue,angle:number,prepared:PreparedContact|undefined){
  if(!prepared||closed||ac.state!=='running'||prepared.radius<=0||prepared.distance>prepared.radius||duplicateContact(e))return
  playContact(e,angle,prepared,()=>prepared.clear)
 }
 function playContact(e:Cue,angle:number,{distance,radius,dx,dy,kind}:Omit<PreparedContact,'clear'>,isClear:()=>boolean){
  const rank=priority(kind)
  if(voices.size>=budget){const low=[...voices].find(v=>v.priority<rank);if(!low)return;dispose(low,true)}
  let n=Math.abs(e.variant??e.seq)%6
  if(n===last.get(kind))n=(n+1)%6
  last.set(kind,n)
  const key=kind+'/'+n;let buffer=cache.get(key)
  if(buffer)cache.delete(key)
  else{const rate=Math.min(32000,ac.sampleRate),data=samples(kind,n,rate);buffer=ac.createBuffer(1,data.length,rate);buffer.copyToChannel(data,0)}
  cache.set(key,buffer);if(cache.size>contactCacheLimit)cache.delete(cache.keys().next().value!)
  const source=ac.createBufferSource(),gain=ac.createGain(),pan=ac.createStereoPanner(),clear=isClear()
  pan.pan.value=stereo(dx,dy,angle)
  gain.gain.value=(clear?.56:.19)*(1-.75*distance/radius)/(1+distance*.12)*(rank===0?.85:1)
  source.buffer=buffer
  const v:Voice={source,gain,pan,priority:rank}
  if(clear)source.connect(gain)
  else{const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=Math.max(520,2150-(e.loss??11)*112);source.connect(f).connect(gain);v.filter=f}
  gain.connect(pan).connect(bus);voices.add(v)
  source.onended=()=>dispose(v)
  source.start()
 }
 function close(){if(closed)return;closed=true;for(const v of [...voices])dispose(v,true);cache.clear();last.clear();bus.disconnect();master.disconnect()}
 return {play,playPrepared,close,sources:()=>voices.size,cached:()=>cache.size}
}
