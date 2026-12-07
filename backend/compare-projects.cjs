require("dotenv").config();

try {
    const db = new URL(process.env.DATABASE_URL);
    const username = decodeURIComponent(db.username);
    const dbProjectRef = username.includes(".")
        ? username.split(".").pop()
        : "Not identifiable from username";

    const supabase = new URL(process.env.SUPABASE_URL);
    const supabaseProjectRef = supabase.hostname.split(".")[0];

    console.log("Database project reference:", dbProjectRef);
    console.log("Supabase project reference:", supabaseProjectRef);
    console.log(
        "Project references match:",
        dbProjectRef === supabaseProjectRef
    );
} catch {
    console.log("Could not safely parse the configuration.");
}
