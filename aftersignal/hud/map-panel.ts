import type {World} from '../sim.ts'
import {dist} from '../sim.ts'
import type {Scene} from '../worldgen/scene.ts'
import {floorAt} from '../worldgen/scene.ts'
import {localNames} from '../worldgen/scenario.ts'
import {mapView} from '../cartography.ts'
import type {Directions} from '../worldgen/transport.ts'
import {worldCode} from '../worldgen/catalog.ts'
type Mode='foot'|'car'
const get=(id:string)=>document.getElementById(id)!
export function mapPanel(route:(target:number,mode:Mode,avoid?:string)=>void,close:()=>void,floor:()=>void,redraw:()=>void,cancelRequest:()=>void){
 const root=get('mapPanel'),main=get('mapMain'),sites=get('mapSites'),foot=get('mapFoot'),car=get('mapCar'),floorButton=get('mapFloor') as HTMLButtonElement
 const rows:HTMLButtonElement[]=[]
 let mode:Mode='foot',target=-1,lastDirections:Directions|undefined
 function modeSet(value:Mode){mode=value;foot.setAttribute('aria-pressed',String(value==='foot'));car.setAttribute('aria-pressed',String(value==='car'));if(target>=0)route(target,mode)}
 foot.onclick=()=>modeSet('foot');car.onclick=()=>modeSet('car')
 get('mapClose').onclick=close;floorButton.onclick=floor
 get('mapAvoid').onclick=()=>{const d=mapView.directions;if(d?.path?.lanes.length)route(d.target,d.mode as Mode,d.path.lanes[Math.floor(d.path.lanes.length/2)])}
 get('mapReset').onclick=()=>{cancelRequest();mapView.directions=undefined;lastDirections=undefined;target=-1;redraw()}
 let count=0
 function update(w:World,scene:Scene,id:string,goal:number,showFloor:boolean,key:string){
  root.hidden=false;root.classList.toggle('floor',showFloor);main.hidden=showFloor
  const p=w.players[id],h=scene.map.header,d=mapView.directions
  get('mapTitle').textContent=showFloor?'План этажа':h.name
  get('mapSubtitle').textContent=showFloor?'Этаж '+(p.level+1):h.kind==='osm'?'OSM · '+h.date:'2,048 × 2,048 км · '+worldCode(h.id)
  floorButton.hidden=!floorAt(w,p);floorButton.textContent=showFloor?'Карта района':'План этажа'
  get('mapHints').textContent=showFloor?key+' · Закрыть':key+' · Закрыть · Колесо: масштаб'
  const names=localNames(w)
  if(count!==w.sites.length){
   count=w.sites.length;sites.replaceChildren();rows.length=0
   for(let i=0;i<count;i++){
    const row=document.createElement('button');row.type='button';row.dataset.mapSite=String(i)
    const stamp=document.createElement('strong'),name=document.createElement('span'),range=document.createElement('small')
    stamp.textContent=String(i+1).padStart(2,'0');name.className='site-name';range.className='site-range'
    row.append(stamp,name,range);row.onclick=()=>{target=i;route(i,mode)}
    rows.push(row);sites.append(row)
   }
  }
  if(d!==lastDirections){lastDirections=d;if(d){target=d.target;if(d.mode==='car'||d.mode==='foot'){mode=d.mode;foot.setAttribute('aria-pressed',String(mode==='foot'));car.setAttribute('aria-pressed',String(mode==='car'))}}}
  for(let i=0;i<rows.length;i++){
   const row=rows[i],name=names[i]??'Пункт '+(i+1)
   row.querySelector('.site-name')!.textContent=name
   row.querySelector('.site-range')!.textContent=Math.round(dist(w.sites[i],p))+' м'
   row.setAttribute('aria-pressed',String((d?.target??goal)===i))
  }
  get('mapRouteText').textContent=d?(d.avoid?'Объезд · ':d.mode==='car'?'Фургон · ':'Пешком · ')+(d.path?Math.round(d.path.distance)+' м по улицам':'Связного пути нет'):'Выберите место или нажмите 1–5.'
  ;(get('mapAvoid') as HTMLButtonElement).disabled=!d?.path?.lanes.length
  ;(get('mapReset') as HTMLButtonElement).disabled=!d
 }
 function hide(){if(!root.hidden)cancelRequest();root.hidden=true}
 return {update,hide,owns:(target:EventTarget|null)=>target instanceof Node&&root.contains(target)}
}
