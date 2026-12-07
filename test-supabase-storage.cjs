const fs = require("fs");
const path = require("path");
const { createClient } = require("./backend/node_modules/@supabase/supabase-js");

require("dotenv").config({
    path: path.resolve("./backend/.env")
});

async function test() {
    const supabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_ROLE_KEY
    );

    const { data, error } = await supabase.storage.listBuckets();

    if (error) {
        console.log("Storage connection failed:", error.message);
        return;
    }

    console.log("Storage connection: SUCCESS");
    console.log("Configured bucket exists:",
        data.some(bucket => bucket.name === process.env.SUPABASE_STORAGE_BUCKET)
    );
}

test().catch(error => console.log("Test failed:", error.message));
