import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// One focused actual Chromium local raster and thermal-state check.
const id=randomUUID(),world=district('training',buildScene('training'));world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5487},async({open})=>{
 const view=await open('thermal-steam-raster',id,{enter:false})
 const result=await view.page.evaluate(async()=>{
  const {paintVehicle,paintRoadVehicle,vehicleCoolingVent,vehicleCoolingVentLocal,vanBounds}=await import('/worldgen/vehicle-art.ts')
  const {roadSteamAmount,vanSteamAmount,paintVehicleSteam}=await import('/worldgen/vehicle-steam.ts')
  const {roadPrototype,roadServiceAccess}=await import('/worldgen/road-prototypes.ts')
  const kinds=['van','sedan','hatchback','coupe','pickup','wagon','suv','minivan','minibus','ambulance','boxtruck','flatbed']
  const reject=[roadSteamAmount(undefined),roadSteamAmount({tempC:100,coolantLeak:true}),roadSteamAmount({tempC:115,lowCoolant:true}),roadSteamAmount({tempC:120}),roadSteamAmount({tempC:NaN,coolantLeak:true}),vanSteamAmount(undefined),vanSteamAmount({engineTempC:115,coolantMl:0,coolantLeak:true}),vanSteamAmount({engineTempC:115,coolantMl:1000}),vanSteamAmount({engineTempC:100,coolantMl:1000,coolantLeak:true})]
  if(reject.some(Boolean))throw Error('cold, dry, unknown or leak-free creates fake steam')
  if(!(roadSteamAmount({tempC:105,coolantLeak:true})>0&&roadSteamAmount({tempC:115,coolantLeak:true})===1&&vanSteamAmount({engineTempC:115,coolantMl:100,coolantLeak:true})===1))throw Error('actual hot leak missing')
  const canvas=new OffscreenCanvas(400,340),g=canvas.getContext('2d',{willReadFrequently:true}),k=35,x=200,y=215
  const pixels=()=>new Uint32Array(g.getImageData(0,0,canvas.width,canvas.height).data.buffer)
  const difference=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)n+=Number(a[i]!==b[i]);return n}
  let cases=0,healthyExact=0,dryExact=0,hotVisible=0,farOccluded=0,temporal=0,changedPixels=0
  for(const kind of kinds)for(let view=0;view<8;view++){
   const yaw=view*Math.PI/4,cam=(view+1)%4,open=!!(view%2),bounds=kind==='van'?vanBounds:roadPrototype(kind).bounds,local=vehicleCoolingVentLocal(kind,open),vent=vehicleCoolingVent(kind,yaw,cam,open)
   if(!(Math.abs(local[0])<=bounds.halfLength&&Math.abs(local[1])<=bounds.halfWidth+.06&&local[2]>0&&local[2]<bounds.height))throw Error('vent outside real native body '+kind)
   const draw=()=>{g.reset();g.fillStyle='#394b40';g.fillRect(0,0,canvas.width,canvas.height)
    if(kind==='van')paintVehicle(g,x,y,k,cam,{yaw,powered:false,frontBody:100,hoodOpen:open})
    else paintRoadVehicle(g,x,y,k,cam,kind,{yaw,powered:false,condition:100,serviceOpen:open})
   }
   draw();const before=pixels(),alpha=g.globalAlpha
   const dry=kind==='van'?vanSteamAmount({engineTempC:115,coolantMl:0,coolantLeak:true}):roadSteamAmount({tempC:115,lowCoolant:true})
   if(paintVehicleSteam(g,x,y,k,kind,yaw,cam,open,0,1.3,kind)!==0||difference(before,pixels()))throw Error('healthy raster changed '+kind);healthyExact++
   if(paintVehicleSteam(g,x,y,k,kind,yaw,cam,open,dry,1.3,kind)!==0||difference(before,pixels()))throw Error('dry raster changed '+kind);dryExact++
   const hot=kind==='van'?vanSteamAmount({engineTempC:115,coolantMl:50,coolantLeak:true}):roadSteamAmount({tempC:115,coolantLeak:true,lowCoolant:true})
   const n=paintVehicleSteam(g,x,y,k,kind,yaw,cam,open,hot,1.30,kind),first=pixels(),count=difference(before,first)
   if(g.globalAlpha!==alpha)throw Error('canvas alpha leak')
   if(vent.visible){if(n<1||n>4||count<45)throw Error('missing bounded actual hot steam raster '+kind+' '+view);hotVisible++;changedPixels+=count
    draw();paintVehicleSteam(g,x,y,k,kind,yaw,cam,open,hot,1.82,kind)
    if(!difference(first,pixels()))throw Error('static fake cloud');temporal++
   }else{if(n||count||kind==='van'||roadServiceAccess(kind)!=='cab-side')throw Error('far cab side leaks effect');farOccluded++}
   cases++
  }
  return {cases,healthyExact,dryExact,hotVisible,farOccluded,temporal,changedPixels}
 })
 console.log('ROTLINE_STEAM_NATIVE_RASTER '+JSON.stringify(result))
 assert.equal(result.cases,96);assert.equal(result.healthyExact,96);assert.equal(result.dryExact,96);assert(result.hotVisible>70&&result.farOccluded>0&&result.temporal===result.hotVisible)
})
