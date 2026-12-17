import {z} from 'zod'
export const rooms=['The Yard','Studio A','Studio B'] as const
export const intensity=['Low','Low–Medium','Medium','Medium–High','High']
export const levels=['All levels','Beginner','Intermediate','Advanced']
export const integer=z.coerce.number().int()
export const title=z.string().trim().min(2).max(70)
export const text=z.string().trim().max(600)
export const date=z.iso.datetime()
export const coach=integer.nonnegative()
export const capacity=integer.min(1).max(100)
export const schedule=z.object({programme:integer.nonnegative(),coach:coach.optional(),room:z.enum(rooms),starts:date,capacity,repeat:integer.min(1).max(12).default(1),interval:z.enum(['Daily','Weekly']).default('Weekly'),cutoff:integer.min(0).max(1440).default(5),horizon:integer.min(1).max(180).default(60)})
export const programmeSchema=z.object({name:title,description:text.min(10),gear:text.min(2),coach,minutes:integer.min(10).max(180),intensity:z.enum(intensity),level:z.enum(levels),image:integer.min(0).max(7),capacity,minPlan:integer.min(0).max(4),archived:z.boolean()})
export const trainerSchema=z.object({name:title,bio:text.min(10),image:integer.min(8).max(13),experience:z.preprocess(v=>v===''||v==null?null:v,integer.min(0).max(60).nullable()),archived:z.boolean()})
export const planSchema=z.object({price:integer.min(1).max(100000),credits:integer.min(0).max(100),pt:integer.min(0).max(30)})
export const preferences=z.object({phone:z.string().trim().regex(/^[+0-9 ()-]{0,22}$/),interests:text,reminders:z.boolean(),expiry:z.boolean(),publicScore:z.boolean(),avatar:integer.min(0).max(15),classes:z.array(integer).max(100),trainers:z.array(integer).max(100)})
export const defaultPrefs={avatar:15,phone:'',interests:'',reminders:true,expiry:true,publicScore:false,classes:[] as number[],trainers:[] as number[]}
export const rewardCosts={class:200,private:400}
export const planDays=(months:number)=>months===12?365:months*30
export const clock=z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const names:Record<string,string>={pt:'Private sessions',credits:'Classes per cycle',minPlan:'Minimum plan',gear:'Equipment',bio:'Biography',repeat:'Number of sessions',cutoff:'Close minutes before',horizon:'Open days before',phone:'Contact number',opens:'Opening time',closes:'Closing time',title:'Badge name',goal:'Goal',experience:'Years of coaching'}
/** Turn a validation failure into a sentence that names the field. */
export function explain(e:z.ZodError,label=''){
 const i=e.issues[0] as any,key=String(i.path.at(-1)??'')
 const name=label||names[key]||key.charAt(0).toUpperCase()+key.slice(1)
 if(!name)return 'Check the details and try again'
 const unit=i.origin==='string'?' characters':''
 if(i.code==='too_small')return name+' must be at least '+i.minimum+unit
 if(i.code==='too_big')return name+' must be at most '+i.maximum+unit
 return 'Enter a valid '+name.toLowerCase()
}
export function field<T>(label:string,schema:z.ZodType<T>,value:unknown):T{
 const r=schema.safeParse(value)
 if(!r.success)throw new RangeError(explain(r.error,label))
 return r.data
}
export function price(base:number,months:number,discount:number){
 return Math.round(base*months*(months===12?0.8:months===3?0.9:1)*(1-discount/100))
}
