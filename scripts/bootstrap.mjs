import { createClient } from "@supabase/supabase-js"
if (process.argv.length !== 3 || !/^([0-9a-f-]{36})$/i.test(process.argv[2])) throw Error("Supply the confirmed, registered user UUID")
const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY)
const { error } = await db.rpc("provision_admin", { subject_id: process.argv[2] })
if (error) throw Error("Bootstrap rejected. Check registration and existing admin grants.")
console.log("Initial administrator granted.")
