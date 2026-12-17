import type postgres from 'postgres'
import {sql} from './runtime'
export {sql}
export type Tx=postgres.TransactionSql

/** Adds missing days to a schedule, and sample members to a new space. Defined in migrations/004.sql. */
export const seed=(t:Tx,space:string)=>t`select seed_space(${space})`
/** Daily work: extend the studio schedule and remove demo spaces, which expire after two hours. */
export async function tidy(){
 await sql.begin(t=>seed(t,'studio'))
 await sql`delete from tokens where expires<now()`
 for(const {space} of await sql`select space from accounts where space<>'studio' and email='guest@demo.invalid' and created<now()-interval '3 hours' order by id limit 5`)await sql.begin(async t=>{
 for(const table of ['sessions','enquiries','accounts','studio_config','blocks','schedule_seed'])await t`delete from ${t(table)} where space=${space}`
 })
}
