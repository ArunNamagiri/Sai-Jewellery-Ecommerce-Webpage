const fs = require("fs");
const env = fs.readFileSync("./backend/.env", "utf8");

for (const name of [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_STORAGE_BUCKET"
]) {
    const found = new RegExp("^\\s*" + name + "\\s*=", "m").test(env);
    console.log(name + ":", found ? "Present" : "Missing");
}
