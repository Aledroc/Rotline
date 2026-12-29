/** Anchor indices are kept compatible with the original five-site scenario. */
export const names=['Прачечная','Фургон','Мастерская','Участок','Больница']
type Place={region:string}
export function localNames(w:Place){
 if(w.region.endsWith('~island'))return ['Маяк','Фургон','Причал','Радиопост','Медпункт']
 if(w.region.endsWith('~forest'))return ['Лагерь','Фургон','Ремонтный навес','Радиопост','Медпункт']
 if(w.region.endsWith('~polar'))return ['Зимовье','Фургон','Гараж','Метеостанция','Медпункт']
 return names
}
export function fieldSupplies(terrain:string):Record<string,number>{
 if(!['forest','polar','island'].includes(terrain))return {}
 const starter:Record<string,number>={drink_01:5,pantry_07:4,paper_01:1,power_13:1,camp_04:1}
 if(terrain==='polar')Object.assign(starter,{wear_05:1,wear_14:1,guard_09:1,guard_10:1})
 if(terrain==='forest')Object.assign(starter,{camp_08:1,camp_11:1})
 return starter
}
