
require("dotenv").config();

const { spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const exe = "C:\\Program Files\\PostgreSQL\\19\\bin\\pg_dump.exe";
const output = path.resolve("..", "backup-making-charges", "pre-making-charges.dump");
const temp = output + ".partial";

if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL was not loaded.");
}

console.log("Starting backup...");

const result = spawnSync(exe, [
    "--dbname", process.env.DATABASE_URL,
    "--format=custom",
    "--no-owner",
    "--no-acl",
    "--verbose",
    "--file", temp
], { stdio: "inherit" });

if (result.error) throw result.error;

if (result.status !== 0) {
    throw new Error("pg_dump failed: " + result.status);
}

if (!fs.existsSync(temp) || fs.statSync(temp).size === 0) {
    throw new Error("Backup file is empty.");
}

fs.renameSync(temp, output);

console.log("Backup created:", output);
console.log("Size:", fs.statSync(output).size, "bytes");
