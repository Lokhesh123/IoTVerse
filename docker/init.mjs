import {existsSync,readFileSync,appendFileSync} from "node:fs"
import {randomBytes} from "node:crypto"
const file=new URL("../.env",import.meta.url)
const env=existsSync(file)?readFileSync(file,"utf8"):""
for(const key of ["DB_PASSWORD","JWT_SECRET","ADMIN_CODE"])if(!new RegExp("^"+key+"=","m").test(env))appendFileSync(file,"\n"+key+"="+randomBytes(32).toString("hex")+"\n",{mode:0o600})
