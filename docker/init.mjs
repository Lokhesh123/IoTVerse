import { existsSync, readFileSync, appendFileSync, writeFileSync } from "node:fs"
import { randomBytes } from "node:crypto"

const file = new URL("../.env", import.meta.url)
if (!existsSync(file)) {
  const template = readFileSync(new URL("../.env.example", import.meta.url))
  writeFileSync(file, template, { flag: "wx", mode: 0o600 })
}
const env = readFileSync(file, "utf8")
const hasKey = key => new RegExp("^\\s*(?:export\\s+)?" + key + "\\s*=", "m").test(env)
for (const key of ["JWT_SECRET", "ADMIN_CODE"]) {
  if (!hasKey(key)) {
    appendFileSync(file, "\n" + key + "=" + randomBytes(32).toString("hex") + "\n")
  }
}
console.log("Check DB_URL, DB_USER and DB_PASSWORD in .env before starting. See documentation/server.md.")
