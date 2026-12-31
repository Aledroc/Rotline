/** Snapshot of one participant in a timed gameplay activity, not a medical model. */
import type {Position} from '../worldgen/scene.ts'
import type {Zone,Treatment} from './model.ts'
export type PatientPose={x:number,y:number,level:number,deck:number,episodes:number}
type Patient=Position & {body:Pick<Zone,'episode'>[],vital:{life:number,deceased?:string,down?:{at:number}}}
export function patientPose(p:Patient):PatientPose{
 return {x:p.x,y:p.y,level:p.level??0,deck:p.track?.deck??0,
  episodes:p.body.reduce((n,z)=>n+(z.episode??0),0)}
}
/** A new wound event is not the same as continuing loss from a preexisting
 * game status. Do not compare patient HP; that would cancel needed care. */
export function patientInterrupted(job:Pick<Treatment,'patientPose'|'victimLife'|'downAt'>,p:Patient){
 const old=job.patientPose
 if(!old)return ''
 if(p.vital.life!==job.victimLife||p.vital.deceased||p.vital.down?.at!==job.downAt)return 'Состояние напарника изменилось'
 if((p.level??0)!==old.level||(p.track?.deck??0)!==old.deck||Math.hypot(p.x-old.x,p.y-old.y)>.12)
  return 'Напарник сдвинулся'
 if(p.body.reduce((n,z)=>n+(z.episode??0),0)!==old.episodes)return 'Напарник получил новую травму'
 return ''
}
export function declineKey(patient:string,helper:string,job:Pick<Treatment,'victimLife'|'life'|'revision'|'start'|'op'|'zone'>){
 return 'decline:'+JSON.stringify([patient,helper,job.victimLife,job.life,job.revision,job.start,job.op,job.zone])
}
/** A single glanceable existing-H alert; the detailed panel is still the
 * source of all readings. Exact current-game thresholds, no new physiology. */
export function needWarning(p:{water:number,food:number,alertness:number,energy:number,winded?:boolean,vital:{cold:number,wet:number,heat?:number}}){
 if(p.water<=0)return 'Нет воды'
 if(p.food<=0)return 'Нет еды'
 if(p.vital.cold>85)return 'Сильный холод'
 if((p.vital.heat??0)>85)return 'Сильный перегрев'
 if(p.water<30)return 'Жажда'
 if(p.food<25)return 'Голод'
 if(p.alertness<10)return 'Сильная усталость'
 if(p.vital.cold>60)return 'Холод'
 if((p.vital.heat??0)>55)return 'Перегрев'
 if(p.winded||p.energy<20)return 'Нет сил'
 if(p.alertness<25)return 'Недосып'
 if(p.vital.wet>60)return 'Промокание'
 return ''
}
