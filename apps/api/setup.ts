import {sql} from './db'
import {setup} from './migrate'
try{await setup();console.log('Studio database ready')}finally{await sql.end()}
