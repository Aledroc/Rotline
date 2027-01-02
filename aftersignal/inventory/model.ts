import type {CrateLook} from './crate-carry.ts'
import type {CampPlan} from './camp-claim-shape.ts'
import type {Bounds} from '../worldgen/spatial.ts'
import type {BaseClaim,BaseClaimsView} from './base-claim-state.ts'
import type {MarketQuote} from './market-price.ts'
import type {MarketHold} from './market-hold-state.ts'
import type {CargoRepairView} from './cargo-damage-service.ts'
import type {TowLink} from '../worldgen/tow-state.ts'
import type {HardwareView} from './wheel-hardware-service.ts'
import type {WheelHardware} from '../worldgen/wheel-hardware-state.ts'
import type {VanWheelView} from './van-wheel-service.ts'
import type {ShockMount} from '../worldgen/vehicle-suspension.ts'
import type {ShockServiceView} from './shock-service.ts'
import type {MufflerMounted} from '../worldgen/vehicle-exhaust.ts'
import type {MufflerServiceView} from './muffler-service.ts'
import type {VanHeadlightServiceView} from './van-headlight-service.ts'
import type {RoadHeadlightMounted} from '../worldgen/road-headlights.ts'
import type {RoadHeadlightServiceView} from './road-headlight-service.ts'
import type {RoadRearGlassInstalled} from '../worldgen/road-rear-glass.ts'
import type {RoadRearGlassServiceView} from './road-rear-glass-service.ts'
import type {RoadFrontGlassInstalled} from '../worldgen/road-front-glass.ts'
import type {RoadFrontGlassServiceView} from './road-front-glass-service.ts'
import type {RoadWindowInstalled} from '../worldgen/road-windows.ts'
import type {RoadWindowServiceView} from './road-window-service.ts'
import type {RoadOilMounted} from '../worldgen/road-oil.ts'
import type {RoadCoolingMounted} from '../worldgen/road-cooling.ts'
import type {BrakeMount} from '../worldgen/brake-axle.ts'
import type {VanBrakeView} from './van-brake-service.ts'
import type {RoadBrakeMounted} from '../worldgen/road-brakes.ts'
import type {RoadWheelInstalled} from '../worldgen/road-wheels.ts'
import type {RoadWheelServiceView} from './road-wheel-service.ts'
import type {VanWindowSide} from '../worldgen/van-windows.ts'
import type {RoadElectricalInstalled} from '../worldgen/road-electrical.ts'
import type {RoadElectricalServiceView} from './road-electrical-service.ts'
import type {WheelSlot} from '../worldgen/van-wheels.ts'
import type {VanWorkshopView} from './van-workshop-view.ts'
import type {Position} from '../worldgen/scene.ts'
import type {Plot} from './garden.ts'
import type {CraftPlan} from './recipes.ts'
import type {WorkshopPowerView} from './workshop-power-state.ts'
import type {CorpseLook} from '../infected/corpses.ts'
import type {StorageMount} from './storage.ts'
import type {BedLook} from './bedding-shape.ts'
import type {RainCatchment} from './rain-collector.ts'
import type {ColdMount} from './refrigerator.ts'
import type {SolarMount,SolarLook} from './solar-panel-state.ts'

export type Fluid={type:string,ml:number,quality:number,tempC:number,warm:number}
export type Bin={id:string,rev:number,contents:string[]}
export type Thing=Bin & {
 definitionId:string,parent:string,slot:string,count:number,durability:number,dirt:number,wet:number,
 tempC:number,warm:number,born:number,aged:number,charge:number,fluid?:Fluid,keyOwner?:string,filterMl?:number,rainFrame?:{dirt:number,overflowMl:number},
 tyrePressure?:number,tyrePunctured?:true,tyreStress?:number,spareRimCondition?:number,maxDurability?:number,severeRepair?:boolean,needsCycle?:boolean,magRounds?:number,leftByGroup?:boolean,sealed?:boolean,bound?:string,active?:boolean,cooled?:number,source?:string,cooked?:boolean,meal?:'stew',preserved?:'dried',ration?:1|2,prepared?:number,jammed?:boolean,storage?:StorageMount
}
export type RootKind='pocket'|'belt'|'body'|'hands'|'loaded'|'sling'|'overflow'|'site'|'ground'|'furniture'|
 'remains'|'stock'|'installed'|'vehicle'|'fridge'|'shipment'|'market'|'bed'
export type Root=Bin & {
 kind:RootKind,label:string,capacityMl:number,lengthMm:number,maxLoadG:number,owner?:string,cargoBlocked?:number,legacyCargo?:true,
 where?:Position,object?:string,slot?:string,opened?:boolean,open?:boolean,cold?:number,
 searchMs?:number,unavailable?:boolean,profile?:string,misses?:number[],tableVersion?:number,lastCold?:number,
 infectedCorpse?:CorpseLook,solar?:SolarMount,rain?:RainCatchment,tentYaw?:number,bedYaw?:number
}
export type Ledger={
 version:number,vehicleClassVersion?:1,serial:number,rev:number,seed:string,roots:Record<string,Root>,items:Record<string,Thing>,
 searched:Record<string,string[]>,receipts:Record<string,Receipt[]>,equipment:Record<string,string>,
 history:Record<string,string>,market?:{arrival:number,cash:number,trades:number,relation:number,holds?:Record<string,MarketHold>},van:{bodyMud?:number,hardware?:WheelHardware,shocks?:ShockMount,exhaustGeneration?:number,fuelLine?:number,airGeneration?:number,crankGeneration?:number,feedGeneration?:number,feedLocked?:true,headlights?:RoadHeadlightMounted,locked?:boolean,lockGeneration?:number,hoodOpen?:boolean,hoodGeneration?:number,tyre:'S'|'M'|'L',wheels?:Record<WheelSlot,string>,wheelGeneration?:Record<WheelSlot,number>,wheelMin?:number,wheelWear?:number,wheelPressureMin?:number,brakeGeneration?:number,brakeWear?:number,rearBrake?:BrakeMount,fuel:number,fuelRemainder?:number,diesel:number,oil:number,oilRemainder?:number,engineCondition?:number,frontBody?:number,windows?:Record<VanWindowSide,string>,windowOpen?:Record<VanWindowSide,boolean>,windowGeneration?:Record<VanWindowSide,number>,oilLocked?:boolean,coolant:number,engineTemp?:number,heatLocked?:boolean,electricalLocked?:boolean,service:number,tow:boolean},
 tows?:Record<string,TowLink>,roadHardware?:Record<string,WheelHardware>,roadShocks?:Record<string,ShockMount>,roadMufflers?:Record<string,MufflerMounted>,roadHeadlights?:Record<string,RoadHeadlightMounted>,roadRearGlass?:Record<string,RoadRearGlassInstalled>,roadFrontGlass?:Record<string,RoadFrontGlassInstalled>,roadLocks?:Record<string,string>,roadElectrical?:Record<string,RoadElectricalInstalled>,roadWheels?:Record<string,RoadWheelInstalled>,roadBrakes?:Record<string,RoadBrakeMounted>,roadCooling?:Record<string,RoadCoolingMounted>,roadOil?:Record<string,RoadOilMounted>,roadWindows?:Record<string,RoadWindowInstalled>,refrigerators?:Record<string,ColdMount>,plots?:Plot[],forage?:Record<string,number>,
 spots?:Array<Position & {kind:string,until:number}>,baseClaims?:Record<string,BaseClaim>,
 base:{comfort:number,heat:number,wire:number,defence:number,crops:number,tended:number,water:number,log:string[]}
}
export type Revision={id:string,rev:number}
export type Operation='MoveItem'|'Split'|'Combine'|'Pour'|'UseItem'|'Drop'|'TakeAll'|'Search'|'Dismantle'|'OpenStorage'|
 'Pin'|'Load'|'Unseal'|'Refill'|'Salvage'|'Retrieve'|'Trade'|'TradeBasket'|'MarketHold'|'Craft'
export type TradeBasketRow={from:Revision,itemId:string,itemRev:number,count:number}
export type Request={
 v:1,type:Operation,commandId:string,inputSeq:number,from:Revision,to?:Revision,
 itemId?:string,itemRev?:number,count?:number,other?:Revision,point?:{x:number,y:number},option?:string,basket?:TradeBasketRow[]
}
export type Receipt={
 commandId:string,code:string,state:number,from?:Revision,to?:Revision,itemId?:string,
 message:string,moved?:number,slots?:{id:string,contents:string[]}[]
}
export type ItemWork={
 intent:Request,start:number,until:number,hp:number,origin:Position,label:string,craft?:CraftPlan,camp?:CampPlan,queue?:string[],moved?:number,target?:number
}
export type Carry={
 massG:number,comfortG:number,hands:number,cart?:boolean,cartCondition?:number,held?:string,heldCrateFilled?:true,support?:string,armor?:{index:number,value:number}[],
 packed?:boolean,vision?:number
}
export type Equipment={
 carry:Carry,packing?:ItemWork,pinned?:string[],notes?:string[],cleanliness?:number,morale?:number,
 heatUntil?:number,lightUntil?:number,torchId?:string,mark?:Position & {label:string,until:number},marketCredit?:number,
 bonus?:{until:number,food:number},support?:number,fever?:number,panic?:number,
 gunId?:string,roundDef?:string,magDef?:string,knowledge?:string[],mending?:number,quietUntil?:number,
 singleLoad?:{gun:string,source:string,gunRev:number,sourceRev:number,hp:number,start:number,until:number,kind:'round'|'clip'},
 longReload?:{gun:string,source:string,gunRev:number,sourceRev:number,hp:number,start:number,until:number,committed:boolean,removed:boolean,stowed:boolean,drawn:boolean},
 magPrep?:{gun:string,source:string,gunRev:number,sourceRev:number,hp:number,start:number,until:number},
 weaponLoad?:{start:number,until:number,kind:'round'|'clip'|'magazine'|'packing'},
 clearJam?:{gun:string,until:number,hp:number},cycleWeapon?:{gun:string,until:number,hp:number},weaponCycle?:'needed'|'cycling',weaponFault?:'jammed'|'clearing'|'broken',weaponDef?:string,weaponAmmo?:string,weaponSpread?:number,weaponReserve?:number
}
export type GroundItem=Position & {id:string,definitionId:string,count:number,cart?:boolean,meal?:'stew',storage?:StorageMount & {filled:boolean},crate?:CrateLook,rain?:number,rainYaw?:number,rainClog?:number,camp?:Bounds,solar?:SolarLook,tentYaw?:number,bedding?:BedLook}
export type InventoryView={
 sizes:Record<string,{massG:number,volumeMl:number,useMs?:number,info?:string[]}>,rev:number,roots:Root[],items:Thing[],near:GroundItem[],carry:Carry,personal:string[],money:number,
 quotes?:Record<string,MarketQuote>,trader?:number,baseClaims?:BaseClaimsView,solarDeploy?:boolean,
 workshop?:VanWorkshopView,cargoRepair?:CargoRepairView,roadShock?:ShockServiceView,vanShock?:ShockServiceView,vanBrake?:VanBrakeView,vanWheel?:VanWheelView,vanHardware?:HardwareView,roadHardware?:HardwareView,roadMuffler?:MufflerServiceView,vanMuffler?:MufflerServiceView,roadService?:RoadElectricalServiceView,roadWheel?:RoadWheelServiceView,roadWindow?:RoadWindowServiceView,roadFrontGlass?:RoadFrontGlassServiceView,roadRearGlass?:RoadRearGlassServiceView,roadHeadlight?:RoadHeadlightServiceView,vanHeadlight?:VanHeadlightServiceView,craftHeat?:boolean,craftCooking?:number,craftPower?:WorkshopPowerView,work?:{start:number,until:number,label:string,commandId:string},pinned:string[],alerts:string[],
 contacts:{id:string,rev:number,label:string,ms:number,reason?:string,section?:number,break?:boolean,vehicle?:true}[]
}

