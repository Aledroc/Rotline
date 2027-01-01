import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cityCoordinate,cityPixel,cityPointAt,cityTileUrl,cityLatitude,cityValid,defaultTileTemplate,panCity,tileTemplate,visibleCityTiles,zoomCity,tileWorld,type CityView,type CityPoint} from '../worldgen/city-tiles.ts'
import {clampPreviewCentre} from '../cartography.ts'
import {geodesic} from '../worldgen/geo.ts'
const longitudeDelta=(a:number,b:number)=>Math.abs(((a-b+180)%360+360)%360-180)
const close=(a:CityPoint,b:CityPoint)=>{assert.ok(longitudeDelta(a[0],b[0])<1e-8);assert.ok(Math.abs(a[1]-b[1])<1e-8)}
test('native city slippy view is viewport-only, reversible and independent of world projection',()=>{
 for(const q of [[38.98,45.04],[179.999,0],[-179.999,-23],[-170,cityLatitude]] as CityPoint[])for(const z of [9,12,19])close(cityCoordinate(cityPixel(q,z),z),q)
 assert.ok(!cityValid([0,86]));assert.ok(cityValid([0,cityLatitude]));assert.deepEqual(cityPixel([0,0],12),{x:tileWorld(12)/2,y:tileWorld(12)/2})
 const view:CityView={point:[38.98,45.04],zoom:12},w=600,h=600,x=502,y=287
 const before=cityPointAt(view,x,y,w,h),after=zoomCity(view,15,x,y,w,h);close(cityPointAt(after,x,y,w,h),before)
 const shifted=panCity(view,-500,0);assert.ok(geodesic({lat:view.point[1],lon:view.point[0]},{lat:shifted.point[1],lon:shifted.point[0]})>10000);close(panCity(shifted,500,0).point,view.point)
 for(const v of [view,after,shifted,{point:[179.999,0] as CityPoint,zoom:12}]){
  const tiles=visibleCityTiles(v,w,h);assert.ok(tiles.length>=4&&tiles.length<=16);assert.equal(new Set(tiles.map(t=>t.key)).size,tiles.length)
  for(const t of tiles){assert.ok(t.x>=0&&t.x<2**t.z&&t.y>=0&&t.y<2**t.z);assert.ok(t.left<w&&t.left+256>0&&t.top<h&&t.top+256>0);assert.equal(cityTileUrl(defaultTileTemplate,t),`https://tile.openstreetmap.org/${t.z}/${t.x}/${t.y}.png`)}
 }
 assert.deepEqual(visibleCityTiles(view,0,h),[]);assert.deepEqual(visibleCityTiles(view,2000,h),[])
 assert.equal(tileTemplate(),defaultTileTemplate);assert.equal(tileTemplate('off'),undefined);assert.equal(tileTemplate('http://example.test/{z}/{x}/{y}.png'),undefined);assert.equal(tileTemplate('https://tile.openstreetmap.org/{z}/{x}/{y}.png?nocache=1'),undefined);assert.equal(tileTemplate('https://example.test/maps/{z}/{x}/{y}.webp'),'https://example.test/maps/{z}/{x}/{y}.webp')
 assert.deepEqual(clampPreviewCentre({x:0,y:2048},1),{x:1024,y:1024});assert.deepEqual(clampPreviewCentre({x:0,y:2048},4),{x:256,y:1792})
 console.log('ROTLINE_CITY_VIEW '+JSON.stringify({viewportOnly:true,maximumVisible:16,datelineWrapped:true,anchoredZoom:true,cityPanMetres:geodesic({lat:view.point[1],lon:view.point[0]},{lat:shifted.point[1],lon:shifted.point[0]}),nativeNoBlankEdges:true,explicitProviderOnly:true}))
})
