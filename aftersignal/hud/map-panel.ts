import type {World} from '../sim.ts'
import type {Scene} from '../worldgen/scene.ts'
import {floorAt} from '../worldgen/scene.ts'
import {mapView,type MapHit} from '../cartography.ts'
import type {Directions} from '../worldgen/transport.ts'
import {worldCode} from '../worldgen/catalog.ts'
type Mode='foot'|'car'
const get=(id:string)=>document.getElementById(id)!
/** Single compact map toolbar. Physical destinations are selected directly
 * on the existing map canvas, never from a parallel numbered site list. */
export function mapPanel(route:(target:number,mode:Mode,avoid?:string)=>void,close:()=>void,floor:()=>void,redraw:()=>void,cancelRequest:()=>void,zoom:(amount:number)=>void){
 const root=get('mapPanel'),main=get('mapMain'),foot=get('mapFoot'),car=get('mapCar'),floorButton=get('mapFloor') as HTMLButtonElement,tip=get('mapHover')
 let mode:Mode='foot',target=-1,lastDirections:Directions|undefined,region=''
 function modeSet(value:Mode){mode=value;foot.setAttribute('aria-pressed',String(value==='foot'));car.setAttribute('aria-pressed',String(value==='car'));if(target>=0)route(target,mode)}
 foot.onclick=()=>modeSet('foot');car.onclick=()=>modeSet('car')
 get('mapClose').onclick=close;floorButton.onclick=floor
 get('mapZoomIn').onclick=()=>zoom(-350);get('mapZoomOut').onclick=()=>zoom(350)
 get('mapAvoid').onclick=()=>{const d=mapView.directions;if(d?.path?.lanes.length)route(d.target,d.mode as Mode,d.path.lanes[Math.floor(d.path.lanes.length/2)])}
 function reset(){cancelRequest();mapView.directions=undefined;lastDirections=undefined;target=-1;redraw()}
 get('mapReset').onclick=reset
 function choose(hit:MapHit){if(hit.target===undefined)return;target=hit.target;route(target,mode)}
 function hover(hit:MapHit|undefined,x=0,y=0,touch=false){
  if(!hit){if(!tip.hidden){tip.hidden=true;tip.replaceChildren()}return}
  const text=hit.label,helper=hit.target===undefined?'':touch?'Ещё касание — маршрут':'Нажмите — маршрут'
  if(tip.dataset.label!==text||tip.dataset.helper!==helper||tip.hidden){
   tip.replaceChildren();const strong=document.createElement('strong');strong.textContent=text;tip.append(strong)
   if(helper){const small=document.createElement('small');small.textContent=helper;tip.append(small)}
   tip.dataset.label=text;tip.dataset.helper=helper;tip.hidden=false
  }
  const b=tip.getBoundingClientRect()
  tip.style.left=Math.max(8,Math.min(innerWidth-b.width-8,x+13))+'px'
  tip.style.top=Math.max(8,Math.min(innerHeight-b.height-8,y+13))+'px'
 }
 function update(w:World,scene:Scene,id:string,showFloor:boolean,key:string){
  root.hidden=false;root.classList.toggle('floor',showFloor);main.hidden=showFloor
  const p=w.players[id],h=scene.map.header,d=mapView.directions
  if(region!==h.id){region=h.id;target=-1;lastDirections=undefined;hover(undefined)}
  get('mapTitle').textContent=showFloor?'План этажа':h.name
  get('mapSubtitle').textContent=showFloor?'Этаж '+(p.level+1):h.kind==='osm'?'OSM · '+h.date:'Сгенерировано · '+worldCode(h.id)
  floorButton.hidden=!floorAt(w,p);floorButton.textContent=showFloor?'Карта района':'План этажа'
  get('mapHints').textContent=showFloor?key+' · Закрыть':key+' · Колесо / перетащить'
  if(d!==lastDirections){lastDirections=d;if(d){target=d.target;if(d.mode==='car'||d.mode==='foot'){mode=d.mode;foot.setAttribute('aria-pressed',String(mode==='foot'));car.setAttribute('aria-pressed',String(mode==='car'))}}}
  const status=get('mapRouteText');status.hidden=!d;status.textContent=d?(d.avoid?'Объезд · ':d.mode==='car'?'Фургон · ':'Пешком · ')+(d.path?Math.round(d.path.distance)+' м':'Связного пути нет'):''
  ;(get('mapAvoid') as HTMLButtonElement).disabled=!d?.path?.lanes.length
  ;(get('mapReset') as HTMLButtonElement).disabled=!d&&target<0
  ;(get('mapZoomIn') as HTMLButtonElement).disabled=mapView.zoom>=8
  ;(get('mapZoomOut') as HTMLButtonElement).disabled=mapView.zoom<=1
  if(showFloor)hover(undefined)
 }
 function hide(){if(!root.hidden)cancelRequest();root.hidden=true;hover(undefined)}
 return {update,hide,choose,hover,reset,owns:(target:EventTarget|null)=>target instanceof Node&&root.contains(target)}
}
