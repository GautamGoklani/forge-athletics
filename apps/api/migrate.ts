import postgres from 'postgres'
import {drizzle} from 'drizzle-orm/postgres-js'
import {sql as statement} from 'drizzle-orm'
import {readFileSync} from 'node:fs'
import {sql,seed} from './db'
export async function migrate(){
 const db=postgres(process.env.DATABASE_URL!,{onnotice:()=>{}}); const orm=drizzle(db); try{
 // Dates follow the studio's clock on every connection, including pooled ones that cannot set it themselves.
 await orm.execute(statement.raw("do $$ begin execute format('alter database %I set timezone to %L',current_database(),'Asia/Kolkata'); end $$"))
 for(const name of ['001','002','003','004'])await orm.execute(statement.raw(readFileSync(new URL('./migrations/'+name+'.sql',import.meta.url),'utf8')))}finally{await db.end()}
 const coaches=[
 ['Arjun Mehta','A former powerlifter who breaks down the big lifts into precise, repeatable movements.'],
 ['Ananya Rao','A track athlete who brings pacing drills and team relays to the studio floor.'],
 ['Kabir Singh','A competitive boxer who teaches footwork before power, one combination at a time.'],
 ['Maya Iyer','A distance cyclist who builds each ride around a handpicked playlist.'],
 ['Dev Malik','A movement coach who pairs breath work with controlled mobility drills.'],
 ['Tara Sen','A dancer turned Pilates instructor with an eye for alignment and control.']]
 const programmes=[
 ['Strength & Conditioning',60,'High','Barbell, rack and plates','Build up to a heavy set of squats, presses or pulls. Finish with short loaded carries.',0],
 ['HIIT',45,'High','Battle ropes and bike','Alternate short bursts on the ropes and bike with timed rest. Set your own pace each round.',1],
 ['Functional Training',50,'High','Kettlebells and sled','Rotate through swings, pushes and carries with a partner. Learn to move under load.',0],
 ['Boxing Fitness',45,'High','Bag and gloves','Practice footwork, learn a combination and take it to the heavy bag. No contact sparring.',2],
 ['Indoor Cycling',45,'Medium–High','Studio bike','Ride to the beat through seated climbs, sprints and a long cooldown.',3],
 ['Yoga & Mobility',60,'Low','Mat and blocks','Move slowly through guided flows with extra time for hips, shoulders and breath.',4],
 ['Pilates',50,'Medium','Mat and resistance bands','Use slow mat sequences and light resistance to practice control and balance.',5],
 ['Core & Recovery',40,'Low–Medium','Roller and mat','Ease into a floor circuit of core holds, gentle stretches and foam rolling.',4]]
 for(const [i,[n,b]] of coaches.entries()) await sql`insert into coaches values(${i},${n},${b}) on conflict do nothing`
 for(const [i,[n,m,v,g,d,c]] of programmes.entries()) await sql`insert into programmes values(${i},${n},${m},${v},${g},${d},${c}) on conflict do nothing`
}
export async function setup(){await migrate();await sql.begin(t=>seed(t,'studio'))}
