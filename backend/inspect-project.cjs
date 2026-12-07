require("dotenv").config();

function safeInfo(label, value) {
    if (!value) {
        console.log(`${label}: NOT SET`);
        return;
    }

    try {
        const url = new URL(value);
        const projectRef = url.hostname.endsWith(".supabase.co")
            ? url.hostname.split(".")[0]
            : "Not a Supabase direct hostname";

        console.log(`${label} host: ${url.hostname}`);
        console.log(`${label} project reference: ${projectRef}`);
    } catch {
        console.log(`${label}: Set, but not a valid URL`);
    }
}

safeInfo("DATABASE_URL", process.env.DATABASE_URL);
safeInfo("SUPABASE_URL", process.env.SUPABASE_URL);
