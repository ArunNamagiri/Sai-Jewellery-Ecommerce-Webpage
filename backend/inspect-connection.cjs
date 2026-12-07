require("dotenv").config();
const { Pool } = require("pg");

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

pool.query(`
    SELECT
        current_database() AS database_name,
        current_user AS connected_user,
        current_schema() AS current_schema,
        inet_server_addr()::text AS server_address
`)
.then(result => console.table(result.rows))
.catch(error => console.error(error.message))
.finally(() => pool.end());
