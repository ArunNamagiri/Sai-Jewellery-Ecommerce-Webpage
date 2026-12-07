const fs = require("fs");

const envText = fs.readFileSync("./backend/.env", "utf8");
const match = envText.match(/^\s*SUPABASE_URL\s*=\s*(.*)$/m);

if (!match) {
    console.log("SUPABASE_URL: NOT FOUND");
} else {
    const url = match[1].trim().replace(/^["']|["']$/g, "");
    const hostname = new URL(url).hostname;

    console.log("Supabase host:", hostname);
    console.log(
        "Correct project:",
        hostname === "csburmuocbczmhnmhqxc.supabase.co"
    );
}
