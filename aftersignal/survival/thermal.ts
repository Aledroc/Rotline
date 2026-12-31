/** Original Rotline balance, not a medical model. The same compact equipment
 * table drives the one-second authoritative survival update and item/H hints.
 * Worn physical slots are already validated by inventory refresh. No packet,
 * save schema, per-frame body-part simulation or inventory scan is added. */
export type Protection={warmth:number,rain:number,wind:number}
const gear:Readonly<Record<string,Protection>>={
 wear_01:{warmth:1,rain:0,wind:0},wear_02:{warmth:2,rain:0,wind:0},wear_03:{warmth:6,rain:0,wind:.1},
 wear_04:{warmth:10,rain:0,wind:.12},wear_05:{warmth:9,rain:0,wind:.1},wear_06:{warmth:3,rain:.65,wind:.55},
 wear_07:{warmth:4,rain:.32,wind:.65},wear_08:{warmth:15,rain:.15,wind:.55},wear_09:{warmth:6,rain:.18,wind:.25},
 wear_10:{warmth:7,rain:.12,wind:.25},wear_11:{warmth:2,rain:0,wind:.04},wear_12:{warmth:1,rain:0,wind:.02},
 wear_13:{warmth:0,rain:0,wind:0},wear_14:{warmth:10,rain:0,wind:.1},wear_15:{warmth:2,rain:0,wind:0},
 wear_16:{warmth:4,rain:0,wind:.07},guard_01:{warmth:0,rain:0,wind:0},guard_02:{warmth:2,rain:0,wind:.05},
 guard_08:{warmth:3,rain:0,wind:.06},guard_09:{warmth:2,rain:0,wind:.04},guard_10:{warmth:2,rain:0,wind:.03},
 guard_11:{warmth:1,rain:.1,wind:.03},guard_12:{warmth:0,rain:0,wind:0},clinic_10:{warmth:1,rain:.12,wind:.08}
}
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
export const thermalItem=(id:string)=>gear[id]
export function thermalOutfit(clothing:Record<string,string>):Protection{
 let warmth=0,rain=0,wind=0
 for(const id of Object.values(clothing)){const q=gear[id];if(!q)continue;warmth+=q.warmth;rain+=q.rain;wind+=q.wind}
 return {warmth,rain:Math.min(.8,rain),wind:Math.min(.85,wind)}
}
export function thermalExposure(rain:number,protection:number){
 const i=clamp(rain,0,1)
 return -2*(1-i)+12*i*(1-clamp(protection,0,.8))
}
export function thermalColdRate(temp:number,wet:number,roof:boolean,windSpeed:number,protection:Protection){
 if(temp>=17||temp>=6&&wet<=60)return -3
 // Moisture gradually weakens insulation; cold and wind increase the existing
 // hourly cold meter, not a second unrelated injury model.
 const soaked=clamp(wet,0,100),warmth=protection.warmth*(1-.006*soaked)
 const insulation=1/(1+.075*warmth)
 const chill=roof?1:1+.25*clamp(windSpeed,0,1)*(1-protection.wind)
 const temperature=temp<6?1+clamp((6-temp)/20,0,1.5):1
 const base=temp<6?(roof?1:5)*temperature:1
 return base*insulation*chill*(1+Math.max(0,soaked-35)/130)
}
export function thermalLabel(p:Protection){return `Тепло ${Math.round(p.warmth)} · от ветра ${Math.round(p.wind*100)}%`}

/** Fictional heat-load points per game hour. Use the existing outfit and
 * authoritative weather/one-second update; no second body or weather simulation. */
export function heatStressRate(temp:number,roof:boolean,windSpeed:number,precip:number,outfit:Protection,moving:boolean,running:boolean,heatSource:boolean){
 if(temp<24&&!heatSource)return -13
 const effective=temp+Math.min(7,outfit.warmth*.16)+(running?5:moving?1.6:0)+(heatSource?4:0)-(roof?5.5:0)-Math.min(2.5,Math.max(0,windSpeed)*2.5*(1-outfit.wind))-(roof?0:Math.min(1.7,Math.max(0,precip)*1.7))
 return effective<29?-Math.min(14,(29-effective)*2.5+3):Math.min(26,(effective-29)*2.5)
}
export const heatWaterFactor=(heat:number)=>1+Math.max(0,Math.min(1,(heat-25)/75))*.5
export const heatRecoveryFactor=(heat:number)=>1-Math.max(0,Math.min(1,(heat-25)/75))*.38
