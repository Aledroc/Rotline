import type {Form} from './forms.ts'
/** The original native look and the active movement form are independent only
 * after a confirmed limb injury changes form. Existing saves without this
 * optional field keep their current look; never infer or re-roll a legacy
 * crawler's original outfit. */
const known=new Set<string>(['ordinary','fresh','limping','heavy','crawling','caller'])
export function isAppearanceForm(value:unknown):value is Form{
 return typeof value==='string'&&known.has(value)
}
export function appearanceOf(m:{form?:Form,appearanceForm?:Form}):Form{
 return isAppearanceForm(m.appearanceForm)?m.appearanceForm:isAppearanceForm(m.form)?m.form:'ordinary'
}
