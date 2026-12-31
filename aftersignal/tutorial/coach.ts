import {inAnyVehicle} from '../worldgen/van-seats.ts'
/** Optional training-only UI. It never submits game actions, changes a
 * mission, pauses time, or reads unconfirmed client-side prediction. */
import type {World} from '../sim.ts'
import type {InputBindings} from '../input/bindings.ts'
import type {InventoryView,Receipt,Request} from '../inventory/model.ts'
import {localWalls,isOpen,traversable,type Scene} from '../worldgen/scene.ts'
import {intersects} from '../worldgen/shape.ts'
import {trainingProgress,lootRequestProof,lootReceiptProof,type LootProof,type WalkEvidence,type Lesson} from './progress.ts'
const copy=(keys:InputBindings):Record<Lesson,string>=>({
 walk:keys.movementLabel()+' · пройдите несколько метров. '+keys.label('ShiftLeft')+' — бег.',
 door:'Подойдите к двери. '+keys.label('KeyE')+' открывает её; пройдите через проём.',
 loot:keys.label('KeyI')+' → Рядом. Осмотрите контейнер или поднимите вещь с земли.',
 health:keys.label('KeyH')+' · проверьте состояние тела, раны и потребности.',
 journal:keys.label('KeyJ')+' · взгляните на навыки. Мир сохраняется при выходе.'
})
function crossing(scene:Scene,w:World,a:WalkEvidence,b:WalkEvidence){
 // A real walking segment across an open exterior or internal door/arch.
 // No mark on a window jump, teleport, stair or a teammate's door action.
 if(!traversable(scene,w,a,b,'walk'))return false
 const reach=Math.hypot(b.x-a.x,b.y-a.y)+.4
 return localWalls(w,a,reach).some(e=>(e.kind==='door'||e.kind==='arch')&&isOpen(w,e,scene)&&intersects(a,b,e.a,e.b))
}
export function trainingCoach(profile:string,hud:HTMLElement,kit:HTMLElement,onChoice:()=>void,bindings:InputBindings){
 const model=trainingProgress(profile,localStorage)
 const box=document.createElement('aside');box.id='trainingCoach';box.hidden=true
 box.setAttribute('aria-label','Учебный маршрут')
 const content=document.createElement('div');content.className='training-content';content.setAttribute('role','status');content.setAttribute('aria-live','polite')
 const title=document.createElement('strong'),text=document.createElement('div');text.className='training-text'
 content.append(title,text)
 const buttons=document.createElement('div');buttons.className='training-buttons'
 function button(id:string,label:string,action:()=>void){
  const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label
  b.onclick=()=>{onChoice();action();pending=undefined;view=undefined;paint()}
  buttons.append(b);return b
 }
 const skip=button('trainingSkip','Пропустить',()=>model.skip())
 const resume=button('trainingResume','Продолжить',()=>model.resume())
 const repeat=button('trainingRepeat','Повторить',()=>model.restart())
 skip.setAttribute('aria-label','Пропустить обучение')
 resume.setAttribute('aria-label','Продолжить обучение')
 repeat.setAttribute('aria-label','Повторить обучение с начала')
 box.append(content,buttons);hud.append(box)
 const hint=document.createElement('div');hint.id='trainingInventoryHint';hint.hidden=true
 hint.textContent='Учебный маршрут · «Рядом» → осмотреть или выбрать предмет → «Забрать».'
 const nav=kit.querySelector('.holdings nav')
 nav?.after(hint)
 let pending:LootProof|undefined,view:InventoryView|undefined,stamp='',canLearn=false
 function paint(){
  const state=model.state(),current=model.current(),count=model.count()
  const key=[model.connected(),state.done,state.skipped,bindings.revision()].join(':')
  if(key===stamp)return
  stamp=key;box.hidden=!model.connected()
  box.dataset.lesson=current??'complete';box.dataset.count=String(count)
  box.dataset.mode=state.skipped?'skipped':current?'active':'complete'
  title.textContent=state.skipped?'Обучение · '+count+'/5':current?'Первый выход · '+(count+1)+'/5':'Обучение пройдено'
  text.textContent=state.skipped?'':current?copy(bindings)[current]:'Следуйте цели «Зелёная лампа».'
  text.hidden=state.skipped
  skip.hidden=!current||state.skipped;resume.hidden=!state.skipped;repeat.hidden=!!current&&!state.skipped
  hint.hidden=!model.active()||current!=='loot'
 }
 function observe(w:World,scene:Scene|undefined){
  const training=w.region==='training'&&!!w.geo&&!!scene
  model.connection(training)
  if(!training){canLearn=false;paint();return}
  const p=w.players[profile]
  canLearn=!!p?.online&&p.hp>0&&!p.vital.deceased
  if(model.active()&&p){
   const foot=canLearn&&!p.vital.down&&!p.vital.drag&&!p.track&&!p.wake&&!inAnyVehicle(w,profile)
   model.observe({x:p.x,y:p.y,level:p.level,t:w.t,life:p.vital.life,total:p.motion.distance,foot},(a,b)=>crossing(scene!,w,a,b))
  }
  paint()
 }
 function disconnect(){model.connection(false);pending=undefined;view=undefined;canLearn=false;paint()}
 return {
  observe,disconnect,refresh:paint,
  inventory(v:InventoryView,shown:boolean){view=shown&&model.active()?v:undefined},
  request(packet:object){if(canLearn&&model.active())pending=lootRequestProof(view,packet as Partial<Request>,profile)??pending},
  receipt(r:Receipt){
   if(pending?.commandId!==r.commandId)return
   if(model.active()&&canLearn&&lootReceiptProof(pending,r)){model.mark('loot');paint()}
   pending=undefined
  },
  panel(lesson:'health'|'journal',shown:boolean){if(shown&&canLearn&&model.mark(lesson))paint()},
  owns(target:EventTarget|null){return !!target&&typeof (target as Node).nodeType==='number'&&box.contains(target as Node)}
 }
}

