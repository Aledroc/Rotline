import {settledCity} from '../worldgen/city-auto.ts'
import {cityPixel,cityPointAt,cityTileUrl,cityValid,cityZoom,panCity,tileTemplate,visibleCityTiles,zoomCity,tilePixels,cityMinZoom,cityMaxZoom,type CityPoint,type CityView,type CityTile} from '../worldgen/city-tiles.ts'
const $=(id:string)=>document.getElementById(id)!
/** Human-interactive city browsing only. No server proxy, offline cache or
 * background requests. Browser handles HTTP cache and sends normal Referer. */
export function cityMap(select:(point:CityPoint)=>void,back:()=>void,changed:(view:CityView)=>void,settled:(view:CityView)=>void){
 const host=$('cityMap'),layer=$('cityTiles'),status=$('cityStatus'),controls=$('cityControls'),at=$('cityCoords'),marker=$('cityMarker')
 const zoomIn=$('cityZoomIn') as HTMLButtonElement,zoomOut=$('cityZoomOut') as HTMLButtonElement,retry=$('cityRetry') as HTMLButtonElement
 const template=tileTemplate(import.meta.env?.VITE_ROTLINE_OSM_TILE_URL)
 const attribution=(import.meta.env?.VITE_ROTLINE_OSM_TILE_ATTRIBUTION??'').trim(),extra=$('cityExtraCredit')
 extra.hidden=!attribution;extra.textContent=attribution?` · ${attribution}`:''
 let view:CityView={point:[0,0],zoom:12},opened=false,timer:number|undefined,selected:CityPoint|undefined
 type ImageTile={tile:CityTile,node:HTMLImageElement,state:'loading'|'ready'|'failed'}
 const rendered=new Map<string,ImageTile>(),auto=settledCity(v=>{if(opened)settled(v)})
 const dimensions=()=>({w:host.clientWidth,h:host.clientHeight})
 function cancel(){if(timer!==undefined){clearTimeout(timer);timer=undefined}}
 function report(){
  if(!opened)return
  const all=[...rendered.values()],missing=all.filter(v=>v.state==='failed').length,loading=all.filter(v=>v.state==='loading').length
  status.textContent=!template?'Поставщик обзорной карты отключён или не настроен. Выберите район по координатам.':missing?`Не загрузились ${missing} из ${all.length} плиток. Можно повторить или выбрать точку по координатам.`:loading?'Загружаем видимые плитки карты…':all.length?'Карта для выбора района · не игровой мир':'Подготавливаем карту…'
  retry.hidden=!missing;zoomIn.disabled=view.zoom>=cityMaxZoom;zoomOut.disabled=view.zoom<=cityMinZoom
  at.textContent=`${view.point[1].toFixed(4)}, ${view.point[0].toFixed(4)} · масштаб ${view.zoom}`;host.dataset.zoom=String(view.zoom);host.dataset.lat=String(view.point[1]);host.dataset.lon=String(view.point[0])
 }
 function mark(){
  if(!selected){marker.hidden=true;return}
  const {w,h}=dimensions(),p=cityPixel(view.point,view.zoom),q=cityPixel(selected,view.zoom),size=tilePixels*2**view.zoom,dx=((q.x-p.x+size/2)%size+size)%size-size/2,x=w/2+dx,y=h/2+q.y-p.y
  marker.hidden=x<0||y<0||x>w||y>h;marker.style.left=x+'px';marker.style.top=y+'px'
 }
 function place(node:HTMLImageElement,tile:CityTile){node.style.transform=`translate(${tile.left}px,${tile.top}px)`}
 function position(){
  // Retain already loaded tiles while dragging, but never request neighbors
  // until the user finishes. Same z; if zoom changed, old tiles are hidden.
  const {w,h}=dimensions(),tiles=visibleCityTiles(view,w,h),needed=new Map(tiles.map(v=>[v.key,v]))
  for(const [key,v] of rendered){const q=needed.get(key);v.node.hidden=!q;if(q)place(v.node,q)}
  mark();report()
 }
 function refresh(){
  cancel();if(!opened)return
  const {w,h}=dimensions(),tiles=visibleCityTiles(view,w,h),needed=new Set(tiles.map(v=>v.key))
  for(const [key,v] of rendered)if(!needed.has(key)){v.node.remove();rendered.delete(key)}
  if(template)for(const tile of tiles){
   const old=rendered.get(tile.key);if(old){old.node.hidden=false;place(old.node,tile);continue}
   const node=document.createElement('img'),entry:ImageTile={tile,node,state:'loading'};node.alt='';node.draggable=false;node.decoding='async';node.referrerPolicy='strict-origin-when-cross-origin';node.dataset.tile=`${tile.z}/${tile.x}/${tile.y}`;place(node,tile);rendered.set(tile.key,entry);layer.append(node)
   node.onload=()=>{if(rendered.get(tile.key)===entry){entry.state='ready';node.dataset.state='ready';report()}}
   node.onerror=()=>{if(rendered.get(tile.key)===entry){entry.state='failed';node.dataset.state='failed';report()}}
   node.src=cityTileUrl(template,tile)
  }
  mark();report()
 }
 function queue(){cancel();if(opened)timer=window.setTimeout(refresh,160)}
 function changedView(settle=true){changed(view);position();if(settle){queue();auto.change(view)}}
 function zoom(z:number,x?:number,y?:number){const {w,h}=dimensions(),next=zoomCity(view,z,x??w/2,y??h/2,w,h);if(next===view)return;view=next;changedView()}
 zoomIn.onclick=()=>zoom(view.zoom+1);zoomOut.onclick=()=>zoom(view.zoom-1)
 retry.onclick=()=>{for(const [key,v] of rendered)if(v.state==='failed'){v.node.remove();rendered.delete(key)}refresh()}
 $('cityBackGlobe').onclick=back
 const relative=(e:{clientX:number,clientY:number})=>{const r=host.getBoundingClientRect();return {x:e.clientX-r.left-host.clientLeft,y:e.clientY-r.top-host.clientTop}}
 let drag:{id:number,x:number,y:number,view:CityView,moved:boolean}|undefined,delta=0
 host.onpointerdown=e=>{if(e.button!==0||drag||(e.target as Element).closest('a,button'))return;cancel();auto.cancel();const q=relative(e);host.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:q.x,y:q.y,view,moved:false};host.classList.add('dragging')}
 host.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const q=relative(e),dx=q.x-drag.x,dy=q.y-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){view=panCity(drag.view,dx,dy);changedView(false)}}
 host.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;const q=relative(e),wasDrag=drag.moved||Math.hypot(q.x-drag.x,q.y-drag.y)>5;drag=undefined;host.classList.remove('dragging');if(wasDrag){queue();auto.change(view)}else{const {w,h}=dimensions();select(cityPointAt(view,q.x,q.y,w,h))}}
 host.onpointercancel=()=>{drag=undefined;host.classList.remove('dragging');queue();auto.cancel()}
 host.onwheel=e=>{e.preventDefault();delta+=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?dimensions().h:1);if(Math.abs(delta)<60)return;const step=Math.sign(delta),q=relative(e);delta=0;zoom(view.zoom-step,q.x,q.y)}
 host.onkeydown=e=>{if(e.altKey||e.ctrlKey||e.metaKey)return;const {w,h}=dimensions(),d=Math.min(w,h)*.25
  const shift:Record<string,[number,number]>={ArrowLeft:[d,0],ArrowRight:[-d,0],ArrowUp:[0,d],ArrowDown:[0,-d]}
  if(shift[e.key]){e.preventDefault();view=panCity(view,...shift[e.key]);changedView()}
  else if(['+','=','-'].includes(e.key)){e.preventDefault();zoom(view.zoom+(e.key==='-'?-1:1))}
  else if(e.key==='Enter'||e.key===' '){e.preventDefault();if(!e.repeat){auto.cancel();select(view.point)}}
 }
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(opened){position();queue()}}).observe(host)
 return {show(point:CityPoint,z=12){if(!cityValid(point))return false;opened=true;auto.cancel();view={point,zoom:cityZoom(z)};selected=undefined;host.hidden=controls.hidden=false;report();queue();return true},hide(){opened=false;cancel();auto.cancel();drag=undefined;delta=0;host.hidden=controls.hidden=true;host.classList.remove('dragging');for(const v of rendered.values())v.node.remove();rendered.clear()},shown:()=>opened,view:()=>view,settle:()=>{if(opened)auto.change(view)},selectCentre:()=>{auto.cancel();select(view.point)},marker(point?:CityPoint){selected=point;mark()},focus:()=>host.focus()}
}
