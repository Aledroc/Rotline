import type {XY} from './spatial.ts'
/** Standard slippy-map Web Mercator. These pixels are only a browsing
 * projection, never the game's ellipsoidal metre geometry or authority. */
export type CityPoint=[longitude:number,latitude:number]
export type CityView={point:CityPoint,zoom:number}
export const cityMinZoom=9,cityMaxZoom=19,cityLatitude=85.0511287798066,tilePixels=256
export const defaultTileTemplate='https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const rad=Math.PI/180,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n)),wrap=(n:number,m:number)=>((n%m)+m)%m
export const tileWorld=(z:number)=>tilePixels*2**z
export const cityZoom=(z:number)=>clamp(Math.round(z),cityMinZoom,cityMaxZoom)
export const cityValid=(p:CityPoint)=>Number.isFinite(p[0]+p[1])&&Math.abs(p[1])<=cityLatitude
export function cityPixel([lon,lat]:CityPoint,z:number):XY{
 const s=tileWorld(z),y=Math.log(Math.tan(Math.PI/4+clamp(lat,-cityLatitude,cityLatitude)*rad/2))
 return {x:wrap((lon+180)/360*s,s),y:clamp((1-y/Math.PI)/2*s,0,s)}
}
export function cityCoordinate(p:XY,z:number):CityPoint{
 const s=tileWorld(z)
 return [wrap(p.x,s)/s*360-180,Math.atan(Math.sinh(Math.PI*(1-2*clamp(p.y,0,s)/s)))/rad]
}
export function cityPointAt(view:CityView,x:number,y:number,width:number,height:number){
 const p=cityPixel(view.point,view.zoom);return cityCoordinate({x:p.x+x-width/2,y:p.y+y-height/2},view.zoom)
}
export function panCity(view:CityView,dx:number,dy:number):CityView{
 const p=cityPixel(view.point,view.zoom);return {zoom:view.zoom,point:cityCoordinate({x:p.x-dx,y:p.y-dy},view.zoom)}
}
export function zoomCity(view:CityView,z:number,x:number,y:number,width:number,height:number):CityView{
 z=cityZoom(z);if(z===view.zoom)return view
 const anchor=cityPixel(cityPointAt(view,x,y,width,height),z)
 return {zoom:z,point:cityCoordinate({x:anchor.x-x+width/2,y:anchor.y-y+height/2},z)}
}
export type CityTile={key:string,z:number,x:number,y:number,left:number,top:number}
/** Only tile cells intersecting this actual viewport, no look-ahead. Wrapped
 * copies share their native x/y/z URL but have different display positions. */
export function visibleCityTiles(view:CityView,width:number,height:number):CityTile[]{
 if(!Number.isFinite(width+height)||width<=0||height<=0||width>640||height>640)return []
 const z=cityZoom(view.zoom),n=2**z,p=cityPixel(view.point,z),left=p.x-width/2,top=p.y-height/2,out:CityTile[]=[]
 for(let y=Math.max(0,Math.floor(top/tilePixels));y<=Math.min(n-1,Math.floor((top+height-1e-7)/tilePixels));y++)for(let x=Math.floor(left/tilePixels);x<=Math.floor((left+width-1e-7)/tilePixels);x++)out.push({key:`${z}/${x}/${y}`,z,x:wrap(x,n),y,left:x*tilePixels-left,top:y*tilePixels-top})
 return out
}
/** Explicit configured provider, never rotate or bypass a blocked service. */
export function tileTemplate(value?:string):string|undefined{
 const raw=value?.trim()||defaultTileTemplate
 if(raw==='off'||!['{z}','{x}','{y}'].every(k=>raw.split(k).length===2))return
 try{const u=new URL(raw.replace('{z}','12').replace('{x}','1').replace('{y}','2'));if(u.protocol!=='https:'||u.username||u.password||u.hash||u.hostname==='tile.openstreetmap.org'&&raw!==defaultTileTemplate)return;return raw}catch{return}
}
export const cityTileUrl=(template:string,tile:CityTile)=>template.replace('{z}',String(tile.z)).replace('{x}',String(tile.x)).replace('{y}',String(tile.y))
