const express = require("express");
const axios = require("axios");
const crypto = require("crypto");
const cors = require("cors");
const path = require("path");
const { Pool } = require("pg");
const helmet = require("helmet");
require("dotenv").config();
const createAdminRouter = require("./routes/admin");
const multer = require("multer");
const { fromBuffer } = require("file-type");

const {
    supabase,
    isSupabaseConfigured,
    uploadBufferToSupabase,
    deleteFromSupabase,
} = require("./config/supabase");
const app = express();
// Customer enquiry attachment uploads
const enquiryUpload = multer({

    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024, // 10 MB per file
        files: 5,
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ];

        const allowedExtensions = [
            ".jpg", ".jpeg", ".png", ".webp",
            ".pdf", ".doc", ".docx",
        ];

        const extension = path.extname(file.originalname).toLowerCase();

        if (
            allowedTypes.includes(file.mimetype) &&
            allowedExtensions.includes(extension)
        ) {
            return cb(null, true);
        }

        cb(new Error("Unsupported file type."));
    },
});
// Handle enquiry upload errors
function handleEnquiryUploads(req, res, next) {
    enquiryUpload.array("attachments", 5)(req, res, (error) => {
        if (error) {
            if (error instanceof multer.MulterError) {
                const message =
                    error.code === "LIMIT_FILE_SIZE"
                        ? "Each attachment must be 10 MB or smaller."
                        : error.code === "LIMIT_FILE_COUNT"
                            ? "You can upload a maximum of 5 attachments."
                            : error.message;

                return res.status(400).json({
                    success: false,
                    message,
                });
            }

            return res.status(400).json({
                success: false,
                message: error.message || "Attachment upload failed.",
            });
        }

        next();
    });
}

// Validate uploaded file contents
async function validateEnquiryFiles(files = []) {
    const allowedImageTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
    ];

    for (const file of files) {
        const extension = path.extname(file.originalname).toLowerCase();
        const detected = await fromBuffer(file.buffer);

        if (allowedImageTypes.includes(file.mimetype)) {
            if (!detected || detected.mime !== file.mimetype) {
                throw new Error(`Invalid image file: ${file.originalname}`);
            }
        } else if (extension === ".pdf") {
            if (
                !file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))
            ) {
                throw new Error(`Invalid PDF file: ${file.originalname}`);
            }
        } else if (extension === ".doc") {
            const signature = Buffer.from("D0CF11E0A1B11AE1", "hex");

            if (!file.buffer.subarray(0, 8).equals(signature)) {
                throw new Error(`Invalid DOC file: ${file.originalname}`);
            }
        } else if (extension === ".docx") {
            const signature = Buffer.from("504B0304", "hex");

            if (!file.buffer.subarray(0, 4).equals(signature)) {
                throw new Error(`Invalid DOCX file: ${file.originalname}`);
            }
        } else {
            throw new Error(`Unsupported attachment: ${file.originalname}`);
        }
    }
}

app.set("trust proxy", 1);

const rateLimit = require("express-rate-limit");

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many requests. Please try again later.",
    },
});

app.use("/api", apiLimiter);
app.use(helmet());
app.disable("x-powered-by");

const configuredOrigins = String(process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

const allowedOrigins = new Set([
    "http://localhost:5173",
    "http://localhost:3000",
    "http://localhost:8080",
    "https://jewellery-webpage-hlhm.vercel.app",
    ...configuredOrigins,
]);

app.use(cors({
    origin: function (origin, callback) {
        if (
            !origin ||
            allowedOrigins.has(origin)
        ) {
            callback(null, true);
        } else {
            console.error("Rejected CORS origin:", origin);
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true
}));

app.use(express.json({ limit: "100kb", verify: (req, res, buffer) => { req.rawBody = Buffer.from(buffer); } }));
app.use(express.urlencoded({ extended: false, limit: "100kb" }));
app.use(
    "/uploads",
    express.static(
        path.join(__dirname, "..", "uploads")
    )
);


// ============================================================
// SUPABASE POSTGRESQL
// ============================================================

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false"
    },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000
});


// ============================================================
// ADMIN ROUTES (login, product CRUD with photo upload, silver rate)
// ============================================================

app.use("/api/admin", createAdminRouter(pool));


// ============================================================
// CUSTOMER AUTHENTICATION (Supabase Auth access token)
// ============================================================
async function requireCustomerAuth(req, res, next) {
    if (!isSupabaseConfigured || !supabase) {
        return res.status(503).json({
            success: false,
            message: "Customer authentication is not configured.",
        });
    }

    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ")
        ? authorization.slice(7).trim()
        : "";

    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Please sign in to continue.",
        });
    }

    try {
        const { data, error } = await supabase.auth.getUser(token);
        if (error || !data?.user) {
            return res.status(401).json({
                success: false,
                message: "Your session is invalid or expired. Please sign in again.",
            });
        }
        req.customer = data.user;
        next();
    } catch (error) {
        console.error("Customer authentication error:", error.message);
        return res.status(401).json({
            success: false,
            message: "Unable to verify your sign-in session.",
        });
    }
}

// ============================================================
// CUSTOMER ENQUIRIES
// ============================================================
const enquiryLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many enquiries from this address. Please try again later.",
    },
});


app.post(
    "/api/enquiries",
    enquiryLimiter,
    requireCustomerAuth,
    handleEnquiryUploads,
    async (req, res) => {
        const uploadedPaths = [];
        let client;
        let transactionStarted = false;

        try {
            const authName =
                req.customer.user_metadata?.full_name ||
                req.customer.user_metadata?.name || "";

            const name = String(req.body?.name || authName).trim();
            const phone = String(req.body?.phone || "").trim();
            const message = String(req.body?.message || "").trim();
            const productId = req.body?.product_id
                ? Number(req.body.product_id)
                : null;

            const files = req.files || [];

            if (name.length < 2 || name.length > 150) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid name."
                });
            }

            if (!/^\+?[0-9][0-9\s-]{8,19}$/.test(phone)) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter a valid phone number."
                });
            }

            if (message.length < 2 || message.length > 2000) {
                return res.status(400).json({
                    success: false,
                    message: "Please enter your message."
                });
            }

            if (
                productId !== null &&
                (!Number.isInteger(productId) || productId <= 0)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product."
                });
            }

            if (files.length > 0 && !isSupabaseConfigured) {
                return res.status(503).json({
                    success: false,
                    message: "File storage is not configured."
                });
            }

            await validateEnquiryFiles(files);

            client = await pool.connect();
            await client.query("BEGIN");
            transactionStarted = true;

            const result = await client.query(
                `INSERT INTO customer_enquiries
                    (customer_name, phone, message, product_id, customer_id, customer_email)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING id, customer_name, phone, message, product_id, status, created_at`,
                [
                    name,
                    phone,
                    message,
                    productId,
                    req.customer.id,
                    req.customer.email || null
                ]
            );

            const enquiry = result.rows[0];

            for (const file of files) {
                const uploaded = await uploadBufferToSupabase(
                    file.buffer,
                    file.originalname,
                    "jewellery-enquiries"
                );

                uploadedPaths.push(uploaded.path);

                await client.query(
                    `INSERT INTO enquiry_attachments
                        (enquiry_id, file_name, file_type, file_size, file_url, storage_path)
                     VALUES ($1, $2, $3, $4, $5, $6)`,
                    [
                        enquiry.id,
                        file.originalname,
                        file.mimetype,
                        file.size,
                        uploaded.url,
                        uploaded.path
                    ]
                );
            }

            await client.query("COMMIT");
            transactionStarted = false;

            const whatsappNumber = String(
                process.env.WHATSAPP_NUMBER || ""
            ).replace(/\D/g, "");

            const whatsappText =
                `New enquiry from ${name}\nPhone: ${phone}\n\n${message}`;

            const whatsappUrl = whatsappNumber
                ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(whatsappText)}`
                : null;

            return res.status(201).json({
                success: true,
                enquiry,
                attachments_count: files.length,
                whatsapp_url: whatsappUrl
            });

        } catch (error) {
            if (transactionStarted && client) {
                try {
                    await client.query("ROLLBACK");
                } catch (rollbackError) {
                    console.error("Enquiry rollback error:", rollbackError.message);
                }
            }

            for (const storagePath of uploadedPaths) {
                try {
                    await deleteFromSupabase(storagePath);
                } catch (cleanupError) {
                    console.error("Attachment cleanup error:", cleanupError.message);
                }
            }

            console.error("Create enquiry error:", error);

            return res.status(
                error.message?.startsWith("Invalid") ||
                    error.message?.startsWith("Unsupported")
                    ? 400
                    : 500
            ).json({
                success: false,
                message: error.message?.startsWith("Invalid") ||
                    error.message?.startsWith("Unsupported")
                    ? error.message
                    : "Failed to save your enquiry."
            });

        } finally {
            if (client) {
                client.release();
            }
        }
    }
);

// ============================================================
// GOLD RATE CACHE
// ============================================================

let cachedGoldRates = null;

let goldRatesLastFetched = 0;

const GOLD_CACHE_MINUTES =
    Number(process.env.GOLD_CACHE_MINUTES) || 10;

const GOLD_CACHE_MS = GOLD_CACHE_MINUTES * 60 * 1000;


// ============================================================
// CALCULATE PRODUCT PRICE
// ============================================================


function calculateProductPrice(product, goldRates, silverRates) {
    const weight = parseFloat(product.weight_grams || 0);

    const purity = String(product.purity || "")
        .toUpperCase()
        .trim();

    const metalType = String(product.metal_type || "gold")
        .toLowerCase()
        .trim();

    let metalRate;

    if (metalType === "silver") {
        if (purity.includes("925")) {
            metalRate = Number(silverRates.rate_925);
        } else {
            metalRate = Number(silverRates.rate_999);
        }
    } else {
        metalRate = Number(goldRates.rate_22k);

        if (purity.includes("24K")) {
            metalRate = Number(goldRates.rate_24k);
        } else if (purity.includes("22K")) {
            metalRate = Number(goldRates.rate_22k);
        } else if (purity.includes("18K")) {
            metalRate = Number(goldRates.rate_18k);
        }
    }

    const metalValue = weight * metalRate;

    // Support both legacy fixed charges and new per-gram charges.
    const makingChargeMode = String(
        product.making_charge_mode || "fixed"
    );

    const makingChargePerGram = Number(
        product.making_charge_per_gram ?? 500
    );

    const makingCharges =
        makingChargeMode === "per_gram"
            ? weight * makingChargePerGram
            : parseFloat(product.making_charges || 0);

    const stonePrice = parseFloat(product.stone_price || 0);

    const calculatedPrice =
        metalValue + makingCharges + stonePrice;

    return {
        metal_type: metalType,

        gold_rate_per_gram:
            Math.round((metalRate || 0) * 100) / 100,

        gold_value:
            Math.round((metalValue || 0) * 100) / 100,

        making_charges:
            Math.round(makingCharges * 100) / 100,

        making_charge_mode: makingChargeMode,

        making_charge_per_gram:
            Math.round(makingChargePerGram * 100) / 100,

        stone_price:
            Math.round(stonePrice * 100) / 100,

        calculated_price:
            Math.round(calculatedPrice * 100) / 100
    };
}


// ============================================================
// SAVE GOLD RATES TO NEON
// ============================================================

async function saveGoldRatesToNeon(rates) {

    try {

        await pool.query(
            `
            INSERT INTO gold_rates
            (
                purity,
                rate_per_gram,
                source,
                fetched_at
            )
            VALUES
                ('24K', $1, $4, CURRENT_TIMESTAMP),
                ('22K', $2, $4, CURRENT_TIMESTAMP),
                ('18K', $3, $4, CURRENT_TIMESTAMP)
            `,
            [
                rates.rate_24k,
                rates.rate_22k,
                rates.rate_18k,
                rates.source || "Unknown"
            ]
        );


        console.log(
            "Gold rates saved to Neon."
        );

    } catch (error) {

        console.error(
            "Neon save error:",
            error.message
        );
    }
}


// ============================================================
// GET LAST GOLD RATE FROM NEON
// ============================================================

async function getLatestGoldRateFromNeon() {

    try {

        const result =
            await pool.query(
                `
                SELECT
                    purity,
                    rate_per_gram,
                    source,
                    fetched_at
                FROM gold_rates
                WHERE purity IN
                    ('24K', '22K', '18K')
                ORDER BY fetched_at DESC
                `
            );


        if (
            result.rows.length === 0
        ) {

            throw new Error(
                "No gold rates found in Neon"
            );
        }


        const latestRates = {};


        for (
            const row of result.rows
        ) {

            if (
                latestRates[row.purity] === undefined
            ) {

                latestRates[row.purity] =
                    Number(row.rate_per_gram);
            }
        }


        if (
            !Number.isFinite(
                latestRates["24K"]
            ) ||
            !Number.isFinite(
                latestRates["22K"]
            ) ||
            !Number.isFinite(
                latestRates["18K"]
            )
        ) {

            throw new Error(
                "Incomplete gold rates in Neon"
            );
        }


        const latestFetchedAt =
            result.rows.reduce(
                (latest, row) => {

                    const current =
                        new Date(
                            row.fetched_at
                        );

                    return current > latest
                        ? current
                        : latest;

                },
                new Date(0)
            );


        cachedGoldRates = {

            rate_24k:
                latestRates["24K"],

            rate_22k:
                latestRates["22K"],

            rate_18k:
                latestRates["18K"],

            currency:
                "INR",

            source:
                "Gold API - Neon Cache",

            live:
                false,

            stale:
                true,

            synced_at:
                latestFetchedAt.toLocaleTimeString(
                    "en-IN"
                ),

            timestamp:
                latestFetchedAt.toISOString()
        };


        goldRatesLastFetched =
            Date.now();


        console.log(
            "Using latest gold rates from Supa Database."
        );


        return cachedGoldRates;


    } catch (error) {

        console.error(
            "Neon gold-rate fallback failed:",
            error.message
        );


        // Last-resort fallback.
        // This is only used if both Gold API
        // and Neon have no usable data.

        cachedGoldRates = {

            rate_24k:
                13667.15,

            rate_22k:
                12528.22,

            rate_18k:
                10250.37,

            currency:
                "INR",

            source:
                "Last Known Gold API Rate",

            live:
                false,

            stale:
                true,

            synced_at:
                "Last known rate",

            timestamp:
                null
        };


        goldRatesLastFetched =
            Date.now();


        return cachedGoldRates;
    }
}


// ============================================================
// FETCH LIVE GOLD RATES
// ============================================================

async function fetchGoldRates() {

    const now =
        Date.now();


    // --------------------------------------------------------
    // Use memory cache for 5 minutes
    // --------------------------------------------------------

    if (
        cachedGoldRates &&
        now - goldRatesLastFetched <
        GOLD_CACHE_MS
    ) {

        return cachedGoldRates;
    }

    console.log("Calling SnapData Indian gold rate API...");

    // ====================================================
    // 0. TRY SNAPDATA (DAILY INDIAN GOLD BENCHMARK)
    // Rates are already INR per gram.
    // ====================================================

    try {
        const snapResponse = await fetch(
            "https://snapdata.dev/api/v1/gold/in/latest.json",
            { signal: AbortSignal.timeout(10000) }
        );

        if (!snapResponse.ok) {
            throw new Error(`SnapData HTTP ${snapResponse.status}`);
        }

        const snapData = await snapResponse.json();

        if (
            snapData.dataset !== "gold" ||
            snapData.scope !== "in" ||
            snapData.unit?.currency !== "INR" ||
            snapData.unit?.quantity !== "gram" ||
            !Array.isArray(snapData.observations)
        ) {
            throw new Error("Invalid SnapData response format");
        }

        const observations = snapData.observations;

        const rate24 = observations.find(
            item => item.instrument === "XAU.24K"
        );
        const rate22 = observations.find(
            item => item.instrument === "XAU.22K"
        );
        const rate18 = observations.find(
            item => item.instrument === "XAU.18K"
        );

        if (!rate24 || !rate22 || !rate18) {
            throw new Error("SnapData is missing one or more purity rates");
        }

        const sourceDate = rate24.date;

        if (
            !sourceDate ||
            !/^\d{4}-\d{2}-\d{2}$/.test(sourceDate) ||
            rate22.date !== sourceDate ||
            rate18.date !== sourceDate
        ) {
            throw new Error("Missing, invalid, or inconsistent source dates");
        }

        const sourceTimestamp = Date.parse(`${sourceDate}T00:00:00Z`);

        if (
            !Number.isFinite(sourceTimestamp) ||
            new Date(sourceTimestamp).toISOString().slice(0, 10) !== sourceDate
        ) {
            throw new Error("Invalid SnapData source date");
        }

        const ageInDays = Math.floor(
            (Date.now() - sourceTimestamp) / (24 * 60 * 60 * 1000)
        );

        if (ageInDays < 0 || ageInDays > 3) {
            throw new Error(`SnapData is too old: ${sourceDate}`);
        }

        const ibjaRate24k = Number(rate24.value);
        const ibjaRate22k = Number(rate22.value);
        const ibjaRate18k = Number(rate18.value);

        if (
            !Number.isFinite(ibjaRate24k) || ibjaRate24k <= 0 ||
            !Number.isFinite(ibjaRate22k) || ibjaRate22k <= 0 ||
            !Number.isFinite(ibjaRate18k) || ibjaRate18k <= 0
        ) {
            throw new Error("SnapData contains invalid gold rates");
        }

        cachedGoldRates = {
            rate_24k: Math.round(ibjaRate24k * 100) / 100,
            rate_22k: Math.round(ibjaRate22k * 100) / 100,
            rate_18k: Math.round(ibjaRate18k * 100) / 100,
            currency: "INR",
            source: "SnapData (IBJA daily benchmark)",
            source_date: sourceDate,
            source_status: rate24.status || "unknown",
            live: false,
            stale: ageInDays > 0,
            synced_at: new Date().toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: true
            }),
            timestamp: new Date().toISOString()
        };

        goldRatesLastFetched = now;

        await saveGoldRatesToNeon(cachedGoldRates);

        console.log("=================================");
        console.log("SNAPDATA INDIAN DAILY GOLD BENCHMARK");
        console.log("Source date:", sourceDate);
        console.log("24K INR/gram:", cachedGoldRates.rate_24k);
        console.log("22K INR/gram:", cachedGoldRates.rate_22k);
        console.log("18K INR/gram:", cachedGoldRates.rate_18k);
        console.log("=================================");

        return cachedGoldRates;

    } catch (snapError) {
        console.error("SnapData API error:", snapError.message);
        console.log("Falling back to spot price + premium...");
    }


    try {
        // ====================================================
        // 1. GOLD PRICE (goldapi.io if a key is configured,
        //    otherwise the free unauthenticated spot source)
        // ====================================================

        let goldUsdPerOunce;
        let spotSourceName;
        let spotTimestamp = null;

        if (process.env.GOLD_API_KEY) {

            try {

                const goldApiIoResponse =
                    await fetch(
                        "https://www.goldapi.io/api/XAU/USD",
                        {
                            headers: {
                                "x-access-token":
                                    process.env.GOLD_API_KEY
                            }
                        }
                    );

                if (
                    !goldApiIoResponse.ok
                ) {

                    const errorText =
                        await goldApiIoResponse.text();

                    throw new Error(
                        `GoldAPI.io HTTP ${goldApiIoResponse.status}: ${errorText}`
                    );
                }

                const goldApiIoData =
                    await goldApiIoResponse.json();
                const providerTimestamp = Number(goldApiIoData.timestamp);

                if (Number.isFinite(providerTimestamp) && providerTimestamp > 0) {
                    spotTimestamp = new Date(providerTimestamp * 1000);

                    if (
                        !Number.isFinite(spotTimestamp.getTime()) ||
                        spotTimestamp.getTime() > Date.now() + 60_000
                    ) {
                        throw new Error("GoldAPI.io returned an invalid timestamp");
                    }
                }

                console.log(
                    "GoldAPI.io response:",
                    goldApiIoData
                );

                goldUsdPerOunce =
                    Number(goldApiIoData.price);

                spotSourceName =
                    "GoldAPI.io";

            } catch (goldApiIoError) {

                console.error(
                    "GoldAPI.io error:",
                    goldApiIoError.message
                );

                console.log(
                    "Falling back to free unauthenticated spot API..."
                );
            }
        }

        if (
            !Number.isFinite(goldUsdPerOunce)
        ) {

            const goldResponse =
                await fetch(
                    "https://api.gold-api.com/price/XAU"
                );

            if (
                !goldResponse.ok
            ) {

                const errorText =
                    await goldResponse.text();

                throw new Error(
                    `Gold API HTTP ${goldResponse.status}: ${errorText}`
                );
            }

            const goldData =
                await goldResponse.json();

            console.log(
                "Gold API response:",
                goldData
            );

            goldUsdPerOunce =
                Number(goldData.price);

            spotSourceName =
                "Gold API (free, unauth)";
        }


        if (
            !Number.isFinite(
                goldUsdPerOunce
            )
        ) {

            throw new Error(
                "Invalid XAU price from spot source"
            );
        }


        // ====================================================
        // 2. USD → INR
        // ====================================================

        const fxResponse =
            await fetch(
                "https://api.frankfurter.app/latest?from=USD&to=INR"
            );


        if (
            !fxResponse.ok
        ) {

            const errorText =
                await fxResponse.text();

            throw new Error(
                `USD/INR API HTTP ${fxResponse.status}: ${errorText}`
            );
        }


        const fxData =
            await fxResponse.json();


        const usdToInr =
            Number(
                fxData.rates?.INR
            );


        if (
            !Number.isFinite(
                usdToInr
            )
        ) {

            throw new Error(
                "Invalid USD/INR exchange rate"
            );
        }


        // ====================================================
        // 3. TROY OUNCE  → GRAM
        // ====================================================

        const TROY_OUNCE_GRAMS =
            31.1034768;


        const rawRate24k =
            (
                goldUsdPerOunce *
                usdToInr
            ) /
            TROY_OUNCE_GRAMS;


        // ====================================================
        // 3b. DOMESTIC PREMIUM
        // ====================================================
        // Raw XAU spot converted to INR reflects the
        // international bullion price only. Indian retail gold
        // additionally carries import duty (~6%), GST (3%), and
        // a dealer/bullion-association margin. Without this,
        // displayed rates run ~15-20% below real Indian market
        // rates. Adjust via GOLD_PREMIUM_PERCENT in .env.

        const premiumPercent =
            Number(
                process.env.GOLD_PREMIUM_PERCENT
            ) || 15;

        const rate24k =
            rawRate24k *
            (1 + premiumPercent / 100);


        // ====================================================
        // 4. PURITY
        // ====================================================

        const rate22k =
            rate24k *
            (22 / 24);


        const rate18k =
            rate24k *
            (18 / 24);


        // ====================================================
        // 5. CREATE RATE OBJECT
        // ====================================================

        cachedGoldRates = {

            rate_24k:
                Math.round(
                    rate24k * 100
                ) / 100,

            rate_22k:
                Math.round(
                    rate22k * 100
                ) / 100,

            rate_18k:
                Math.round(
                    rate18k * 100
                ) / 100,

            currency:
                "INR",

            source:
                spotSourceName,

            source_timestamp: spotTimestamp
                ? spotTimestamp.toISOString()
                : null,

            live: Boolean(
                spotTimestamp &&
                Date.now() - spotTimestamp.getTime() <= 30 * 60 * 1000
            ),

            stale: !spotTimestamp ||
                Date.now() - spotTimestamp.getTime() > 30 * 60 * 1000,

            synced_at: new Date().toLocaleTimeString("en-IN", {
                timeZone: "Asia/Kolkata",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hour12: true
            }),

            timestamp:
                new Date().toISOString(),

            gold_usd_per_ounce:
                goldUsdPerOunce,

            usd_inr:
                usdToInr,

            premium_percent:
                premiumPercent
        };


        goldRatesLastFetched =
            now;


        // ====================================================
        // 6. SAVE TO NEON
        // ====================================================

        await saveGoldRatesToNeon(
            cachedGoldRates
        );


        // ====================================================
        // LOG
        // ====================================================

        console.log(
            "================================="
        );

        console.log(
            "LIVE GOLD PRICE"
        );

        console.log(
            "Gold USD/oz:",
            goldUsdPerOunce
        );

        console.log(
            "USD/INR:",
            usdToInr
        );

        console.log(
            "24K INR/gram:",
            cachedGoldRates.rate_24k
        );

        console.log(
            "22K INR/gram:",
            cachedGoldRates.rate_22k
        );

        console.log(
            "18K INR/gram:",
            cachedGoldRates.rate_18k
        );

        console.log(
            "================================="
        );


        return cachedGoldRates;


    } catch (error) {

        console.error(
            "Gold API error:",
            error.message
        );


        console.log(
            "Using latest gold price from Supa Database..."
        );


        return await getLatestGoldRateFromNeon();
    }
}


// ============================================================
// SILVER RATES (owner-entered manually, no external API)
// ============================================================

let cachedSilverRates = null;
let silverRatesLastFetched = 0;
const SILVER_CACHE_MS = 60 * 1000; // 1 minute — it's just a DB read

async function fetchSilverRates() {

    const now = Date.now();

    if (
        cachedSilverRates &&
        now - silverRatesLastFetched < SILVER_CACHE_MS
    ) {
        return cachedSilverRates;
    }

    try {

        const result = await pool.query(
            `SELECT purity, rate_per_gram, updated_at FROM silver_rates`
        );

        const ratesByPurity = {};
        let latestUpdatedAt = null;

        for (const row of result.rows) {
            ratesByPurity[row.purity] = Number(row.rate_per_gram);

            if (!latestUpdatedAt || new Date(row.updated_at) > latestUpdatedAt) {
                latestUpdatedAt = new Date(row.updated_at);
            }
        }

        cachedSilverRates = {
            rate_999: ratesByPurity["999"] ?? 0,
            rate_925: ratesByPurity["925"] ?? 0,
            currency: "INR",
            source: "Set by store owner",
            live: false,
            synced_at: latestUpdatedAt
                ? latestUpdatedAt.toLocaleTimeString("en-IN")
                : "Not available",
            timestamp: latestUpdatedAt ? latestUpdatedAt.toISOString() : null,
        };

        silverRatesLastFetched = now;

        return cachedSilverRates;

    } catch (error) {

        console.error("Silver rate fetch error:", error.message);

        cachedSilverRates = {
            rate_999: 0,
            rate_925: 0,
            currency: "INR",
            source: "Not set yet",
            live: false,
            synced_at: "—",
            timestamp: null,
        };

        silverRatesLastFetched = now;

        return cachedSilverRates;
    }
}


// ============================================================
// DATABASE TEST
// ============================================================

app.get(
    "/api/db-test",
    async (req, res) => {

        try {

            const result =
                await pool.query(
                    "SELECT NOW() AS time"
                );


            res.json({

                success:
                    true,

                message:
                    "Neon PostgreSQL connected",

                time:
                    result.rows[0].time
            });


        } catch (error) {

            console.error(
                "Database connection error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Neon PostgreSQL connection failed",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// DATABASE TABLES
// ============================================================

app.get(
    "/api/db-tables",
    async (req, res) => {

        try {

            const result =
                await pool.query(
                    `
                    SELECT table_name
                    FROM information_schema.tables
                    WHERE table_schema = 'public'
                    ORDER BY table_name
                    `
                );


            res.json({

                success:
                    true,

                tables:
                    result.rows.map(
                        row =>
                            row.table_name
                    )
            });


        } catch (error) {

            console.error(
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Failed to read database tables",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// LIVE GOLD RATES
// ============================================================

app.get(
    "/api/refresh-gold-rates",
    async (req, res) => {

        try {

            // Force fresh API request
            goldRatesLastFetched = 0;

            const rates =
                await fetchGoldRates();


            res.json({

                success:
                    true,

                gold_rates:
                    rates
            });


        } catch (error) {

            console.error(
                "Gold API error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Unable to fetch live gold rates",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// GET GOLD RATES
// ============================================================

app.get(
    "/api/gold-rates",
    async (req, res) => {

        try {

            const rates =
                await fetchGoldRates();


            res.json({

                success:
                    true,

                gold_rates:
                    rates
            });


        } catch (error) {

            console.error(
                "Gold API error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Unable to fetch gold rates",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// GET SILVER RATES (public, owner-entered)
// ============================================================

app.get(
    "/api/silver-rates",
    async (req, res) => {

        try {

            const rates =
                await fetchSilverRates();


            res.json({

                success:
                    true,

                silver_rates:
                    rates
            });


        } catch (error) {

            console.error(
                "Silver rate error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Unable to fetch silver rates",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// PRODUCTS
// ============================================================

app.get(
    "/api/products",
    async (req, res) => {

        try {

            const {
                category,
                q,
                sort,
                metal
            } = req.query;


            // ------------------------------------------------
            // DATABASE QUERY
            // ------------------------------------------------

            let query = `
                SELECT
                    p.id,
                    p.name,
                    p.category,
                    p.description,
                    p.metal_type,
                    p.purity,
                    p.weight_grams,
                    p.making_charges,
                    p.making_charge_mode,
                    p.making_charge_per_gram,
                    p.uses_default_making_charge,
                    p.stone_price,
                    p.image_filename,
                    p.in_stock,
                    p.sku,
                    p.craftsmanship_type,
                    p.availability_type,
                    p.stock_quantity,
                    p.is_sample,
                    p.created_at,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'id', pi.id,
                                'image_url', pi.image_url
                            )
                            ORDER BY pi.sort_order, pi.id
                        ) FILTER (WHERE pi.id IS NOT NULL),
                        '[]'
                    ) AS images
                FROM products p
                LEFT JOIN product_images pi ON pi.product_id = p.id
                WHERE p.is_active = TRUE
            `;


            const params = [];

            let paramIndex = 1;


            // ------------------------------------------------
            // METAL TYPE (gold / silver)
            // ------------------------------------------------

            if (metal) {

                query +=
                    ` AND p.metal_type = $${paramIndex}`;

                params.push(metal);

                paramIndex++;
            }


            // ------------------------------------------------
            // CATEGORY
            // ------------------------------------------------

            if (category) {

                query +=
                    ` AND p.category = $${paramIndex}`;

                params.push(category);

                paramIndex++;
            }


            // ------------------------------------------------
            // SEARCH
            // ------------------------------------------------

            if (q) {

                query += `
                    AND (
                        p.name ILIKE $${paramIndex}
                        OR p.description ILIKE $${paramIndex}
                        OR p.category ILIKE $${paramIndex}
                    )
                `;

                params.push(
                    `%${q}%`
                );

                paramIndex++;
            }


            query += ` GROUP BY p.id `;


            // ------------------------------------------------
            // QUERY DATABASE
            // ------------------------------------------------

            const result =
                await pool.query(
                    query,
                    params
                );


            // ------------------------------------------------
            // GOLD + SILVER RATES
            // ------------------------------------------------

            const goldRates =
                await fetchGoldRates();

            const silverRates =
                await fetchSilverRates();


            // ------------------------------------------------
            // CALCULATE PRODUCT PRICES
            // ------------------------------------------------

            let products =
                result.rows.map(
                    product => {

                        const pricing =
                            calculateProductPrice(
                                product,
                                goldRates,
                                silverRates
                            );


                        return {

                            ...product,

                            ...pricing
                        };
                    }
                );


            // ------------------------------------------------
            // SORT
            // ------------------------------------------------

            if (
                sort === "price_low"
            ) {

                products.sort(
                    (a, b) =>
                        a.calculated_price -
                        b.calculated_price
                );


            } else if (
                sort === "price_high"
            ) {

                products.sort(
                    (a, b) =>
                        b.calculated_price -
                        a.calculated_price
                );


            } else if (
                sort === "name"
            ) {

                products.sort(
                    (a, b) =>
                        a.name.localeCompare(
                            b.name
                        )
                );


            } else {

                products.sort(
                    (a, b) =>
                        new Date(
                            b.created_at
                        ) -
                        new Date(
                            a.created_at
                        )
                );
            }


            // ------------------------------------------------
            // RESPONSE
            // ------------------------------------------------

            res.json({

                success:
                    true,

                gold_rates:
                    goldRates,

                silver_rates:
                    silverRates,

                products
            });


        } catch (error) {

            console.error(
                "Products API error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Failed to load products",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// PRODUCT GOLD RATES
// ============================================================

app.get(
    "/api/products/gold-rates",
    async (req, res) => {

        try {

            const rates =
                await fetchGoldRates();


            res.json({

                success:
                    true,

                gold_rates:
                    rates
            });


        } catch (error) {

            console.error(
                "Gold rate error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Unable to fetch live gold rates",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// SINGLE PRODUCT
// ============================================================

app.get(
    "/api/products/:id",
    async (req, res) => {

        try {

            const id =
                Number(req.params.id);


            if (
                !Number.isInteger(id)
            ) {

                return res.status(400).json({

                    success:
                        false,

                    message:
                        "Invalid product ID"
                });
            }


            const result =
                await pool.query(
                    `
                    SELECT
                        p.id,
                        p.name,
                        p.category,
                        p.description,
                        p.metal_type,
                        p.purity,
                        p.weight_grams,
                        p.making_charges,
                        p.making_charge_mode,
                        p.making_charge_per_gram,
                        p.uses_default_making_charge,
                        p.stone_price,
                        p.image_filename,
                        p.in_stock,
                        p.sku,
                        p.craftsmanship_type,
                        p.availability_type,
                        p.stock_quantity,
                        p.is_sample,
                        p.created_at,
                        COALESCE(
                            json_agg(
                                json_build_object(
                                    'id', pi.id,
                                    'image_url', pi.image_url
                                )
                                ORDER BY pi.sort_order, pi.id
                            ) FILTER (WHERE pi.id IS NOT NULL),
                            '[]'
                        ) AS images
                    FROM products p
                    LEFT JOIN product_images pi ON pi.product_id = p.id
                    WHERE p.id = $1
                    GROUP BY p.id
                    `,
                    [id]
                );


            if (
                result.rows.length === 0
            ) {

                return res.status(404).json({

                    success:
                        false,

                    message:
                        "Product not found"
                });
            }


            const product =
                result.rows[0];


            const goldRates =
                await fetchGoldRates();

            const silverRates =
                await fetchSilverRates();


            const pricing =
                calculateProductPrice(
                    product,
                    goldRates,
                    silverRates
                );


            res.json({

                success:
                    true,

                gold_rates:
                    goldRates,

                silver_rates:
                    silverRates,

                product: {

                    ...product,

                    ...pricing
                }
            });


        } catch (error) {

            console.error(
                "Single product error:",
                error
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Failed to load product",

                error:
                    error.message
            });
        }
    }
);


// ============================================================
// MARKET RATES
// ============================================================

app.get(
    "/api/market-rates",
    async (req, res) => {

        try {

            const rates =
                await fetchGoldRates();

            const silverRates =
                await fetchSilverRates();


            res.json({

                success:
                    true,

                market_rates:
                    rates,

                silver_market_rates:
                    silverRates
            });


        } catch (error) {

            console.error(
                "Market rates error:",
                error.message
            );


            res.status(500).json({

                success:
                    false,

                message:
                    "Unable to load live market rates",

                error:
                    error.message
            });
        }
    }
);

// ============================================================
// CASHFREE PAYMENTS — hosted checkout, server-side order creation
// and signed webhook verification. Credentials stay on the server.
// ============================================================
const cashfreeConfig = () => ({
    clientId: process.env.CASHFREE_CLIENT_ID,
    clientSecret: process.env.CASHFREE_CLIENT_SECRET,
    apiVersion: process.env.CASHFREE_API_VERSION || "2025-01-01",
    mode: process.env.CASHFREE_ENV === "production" ? "production" : "sandbox",
    baseUrl: process.env.CASHFREE_ENV === "production"
        ? "https://api.cashfree.com/pg"
        : "https://sandbox.cashfree.com/pg",
});

function cashfreeHeaders(config) {
    return {
        "Content-Type": "application/json",
        "x-client-id": config.clientId,
        "x-client-secret": config.clientSecret,
        "x-api-version": config.apiVersion,
    };
}

// Payment modes shown on Cashfree's page. Cash on Delivery is deliberately NOT here:
// the store has its own "Pay at store / COD" option, and Cashfree records a COD
// choice as a SUCCESS payment, which would wrongly mark the order as paid.
const CASHFREE_ALLOWED_METHODS =
    process.env.CASHFREE_PAYMENT_METHODS || "cc,dc,ccc,ppc,nb,upi,app,paylater,cardlessemi,dcemi,ccemi";

// Safety net: never treat a Cash on Delivery "payment" as money received.
function isCashfreeCodPayment(payment) {
    if (!payment) return false;
    const text = [
        payment.payment_group,
        payment.payment_method ? Object.keys(payment.payment_method).join(" ") : "",
    ].join(" ").toLowerCase();
    return /(^|[^a-z])cod([^a-z]|$)|cash[_ ]?on[_ ]?delivery/.test(text);
}

async function markCashfreeOrderCod(orderId) {
    await pool.query(
        `UPDATE customer_orders
         SET payment_status = 'unpaid', status = 'requested', updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND payment_status <> 'paid'`,
        [orderId]
    );
}

async function createCashfreeOrder(payload, config) {
    const response = await axios.post(`${config.baseUrl}/orders`, payload, {
        headers: cashfreeHeaders(config), timeout: 15000,
    });
    return response.data;
}

async function markCashfreeOrderPaid(orderId, paymentId) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const locked = await client.query(
            `SELECT id, payment_status FROM customer_orders WHERE id = $1 FOR UPDATE`,
            [orderId]
        );
        if (!locked.rows.length) throw new Error("Order not found.");
        if (locked.rows[0].payment_status !== "paid") {
            await client.query(
                `UPDATE customer_orders
                 SET payment_status = 'paid', status = 'confirmed',
                     cashfree_payment_id = COALESCE($2, cashfree_payment_id),
                     paid_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [orderId, paymentId || null]
            );
            // Reduce stock once, on the unpaid -> paid transition only (webhook retries are no-ops).
            await client.query(
                `UPDATE products p
                 SET stock_quantity = GREATEST(p.stock_quantity - oi.quantity, 0),
                     in_stock = CASE WHEN p.stock_quantity - oi.quantity > 0 THEN 1 ELSE 0 END
                 FROM customer_order_items oi
                 WHERE oi.order_id = $1
                   AND oi.product_id = p.id
                   AND p.availability_type IS DISTINCT FROM 'custom_order'
                   AND COALESCE(p.is_sample, FALSE) = FALSE`,
                [orderId]
            );
        }
        await client.query("COMMIT");
    } catch (error) {
        await client.query("ROLLBACK");
        throw error;
    } finally {
        client.release();
    }
}

// Coupon checks always run on the server against the current database and cart prices.
async function calculateCoupon(client, code, customerId, lines, subtotal, paymentMethod, lock = false) {
    if (!code) return { coupon: null, discount: 0, total: subtotal };
    const normalizedCode = String(code).trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,50}$/.test(normalizedCode)) throw new Error("Enter a valid coupon code.");
    const couponResult = await client.query(`SELECT * FROM coupons WHERE code=$1 ${lock ? "FOR UPDATE" : ""}`, [normalizedCode]);
    const coupon = couponResult.rows[0];
    if (!coupon || !coupon.is_active) throw new Error("This coupon is invalid or inactive.");
    const now = Date.now();
    if (coupon.starts_at && new Date(coupon.starts_at).getTime() > now) throw new Error("This coupon is not active yet.");
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < now) throw new Error("This coupon has expired.");
    if (coupon.usage_limit !== null && Number(coupon.usage_count) >= Number(coupon.usage_limit)) throw new Error("This coupon has reached its usage limit.");
    if (paymentMethod === "cod" && !coupon.allow_cod) throw new Error("This coupon is not valid for pay-at-store orders.");
    if (subtotal < Number(coupon.min_order_amount || 0)) throw new Error(`Minimum order value for this coupon is ₹${Number(coupon.min_order_amount).toLocaleString("en-IN")}.`);
    const assigned = await client.query("SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE customer_id=$2)::int AS mine FROM customer_coupons WHERE coupon_id=$1", [coupon.id, customerId]);
    if (assigned.rows[0].total > 0 && assigned.rows[0].mine === 0) throw new Error("This coupon is assigned to another customer.");
    const used = await client.query("SELECT COUNT(*)::int AS total FROM coupon_redemptions WHERE coupon_id=$1 AND customer_id=$2 AND status IN ('reserved','redeemed')", [coupon.id, customerId]);
    if (used.rows[0].total >= Number(coupon.per_customer_limit)) throw new Error("You have already used this coupon the maximum number of times.");
    if (coupon.first_order_only) {
        const prior = await client.query("SELECT 1 FROM customer_orders WHERE customer_id=$1 AND status <> 'cancelled' LIMIT 1", [customerId]);
        if (prior.rowCount) throw new Error("This coupon is only valid on your first order.");
    }
    const metals = new Set(lines.map(x => String(x.product.metal_type || "gold").toLowerCase()));
    if (coupon.applicable_metal !== "all" && (metals.size !== 1 || !metals.has(coupon.applicable_metal))) throw new Error(`This coupon is valid only for ${coupon.applicable_metal} products.`);
    const eligibleCategories = Array.isArray(coupon.applicable_categories) ? coupon.applicable_categories : [];
    if (eligibleCategories.length && lines.some(x => !eligibleCategories.includes(String(x.product.category || "")))) throw new Error("Your cart contains products that are not eligible for this coupon.");
    let discount = coupon.discount_type === "percentage" ? subtotal * Number(coupon.discount_value) / 100 : Number(coupon.discount_value);
    if (coupon.max_discount !== null) discount = Math.min(discount, Number(coupon.max_discount));
    discount = Math.round(Math.min(subtotal, discount) * 100) / 100;
    return { coupon, discount, total: Math.round((subtotal - discount) * 100) / 100 };
}

async function priceCustomerItems(client, items, lock = false) {
    if (!Array.isArray(items) || items.length < 1 || items.length > 20) throw new Error("Add between 1 and 20 products to your order.");
    const normalized = []; const seen = new Set();
    for (const item of items) {
        const productId = Number(item?.product_id); const quantity = Number(item?.quantity);
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || seen.has(productId)) throw new Error("Invalid product or quantity in cart.");
        seen.add(productId); normalized.push({ productId, quantity });
    }
    const ids = normalized.map(x => x.productId);
    const products = await client.query(`SELECT * FROM products WHERE id=ANY($1::integer[]) AND is_active=TRUE ${lock ? "FOR UPDATE" : ""}`, [ids]);
    if (products.rows.length !== ids.length) throw new Error("One or more products are unavailable. Refresh the catalogue and try again.");
    const [goldRates, silverRates] = await Promise.all([fetchGoldRates(), fetchSilverRates()]);
    const byId = new Map(products.rows.map(p => [Number(p.id), p])); const lines = []; let subtotal = 0;
    for (const item of normalized) {
        const product = byId.get(item.productId);
        const madeToOrder = Boolean(product.is_sample) || product.availability_type === "custom_order";
        if (!madeToOrder && Number(product.stock_quantity) < item.quantity) throw new Error(`Insufficient stock for ${product.name}.`);
        const price = Number(calculateProductPrice(product, goldRates, silverRates).calculated_price);
        if (!Number.isFinite(price) || price <= 0) throw new Error(`Price is unavailable for ${product.name}.`);
        const lineTotal = Math.round(price * item.quantity * 100) / 100;
        subtotal += lineTotal; lines.push({ product, quantity: item.quantity, unit: price, unitPrice: price, lineTotal });
    }
    return { lines, subtotal: Math.round(subtotal * 100) / 100 };
}

app.post("/api/coupons/validate", requireCustomerAuth, async (req, res) => {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const priced = await priceCustomerItems(client, req.body?.items, false);
        const paymentMethod = req.body?.payment_method === "cod" ? "cod" : "online";
        const quote = await calculateCoupon(client, req.body?.code, req.customer.id, priced.lines, priced.subtotal, paymentMethod, false);
        await client.query("COMMIT");
        res.json({ success: true, code: quote.coupon?.code || null, subtotal: priced.subtotal, discount: quote.discount, total: quote.total, message: "Coupon applied successfully." });
    } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        res.status(400).json({ success: false, message: error.message || "Unable to validate coupon." });
    } finally { client.release(); }
});

app.post("/api/payments/cashfree/create-order", requireCustomerAuth, async (req, res) => {
    const config = cashfreeConfig();
    if (!config.clientId || !config.clientSecret) {
        return res.status(503).json({ success: false, message: "Cashfree is not configured yet. Add the server credentials to backend/.env." });
    }

    const items = req.body?.items;
    const phone = String(req.body?.phone || "").trim();
    const metadata = req.customer.user_metadata || {};
    const name = String(req.body?.name || metadata.full_name || metadata.name || "Customer").trim();
    if (!Array.isArray(items) || items.length < 1 || items.length > 20) {
        return res.status(400).json({ success: false, message: "Add between 1 and 20 products to your order." });
    }
    if (name.length < 2 || name.length > 150 || !/^\+?[0-9][0-9\s-]{8,19}$/.test(phone)) {
        return res.status(400).json({ success: false, message: "Enter a valid name and phone number." });
    }
    if (!req.customer.email) {
        return res.status(400).json({ success: false, message: "Your account must have an email address to pay." });
    }

    const normalized = [];
    const seen = new Set();
    for (const item of items) {
        const productId = Number(item?.product_id);
        const quantity = Number(item?.quantity);
        if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 10 || seen.has(productId)) {
            return res.status(400).json({ success: false, message: "Invalid product or quantity in cart." });
        }
        seen.add(productId);
        normalized.push({ productId, quantity });
    }

    const client = await pool.connect();
    let orderId;
    try {
        await client.query("BEGIN");
        const priced = await priceCustomerItems(client, items, true);
        const lines = priced.lines;
        const subtotal = priced.subtotal;
        const quote = await calculateCoupon(client, req.body?.coupon_code, req.customer.id, lines, subtotal, "online", Boolean(req.body?.coupon_code));
        const total = quote.total;
        const orderInsert = await client.query(
            `INSERT INTO customer_orders
             (customer_id, customer_email, customer_name, customer_phone, total_amount, payment_status, coupon_id, coupon_code, discount_amount)
              VALUES ($1,$2,$3,$4,$5,'pending',$6,$7,$8) RETURNING id, total_amount`,
            [req.customer.id, req.customer.email, name, phone, total, quote.coupon?.id || null, quote.coupon?.code || null, quote.discount]
        );
        orderId = orderInsert.rows[0].id;
        for (const line of lines) {
            await client.query(
                `INSERT INTO customer_order_items (order_id, product_id, product_name, quantity, unit_price, line_total)
                 VALUES ($1,$2,$3,$4,$5,$6)`,
                [orderId, line.product.id, line.product.name, line.quantity, line.unit, line.lineTotal]
            );
        }
        if (quote.coupon) {
            await client.query("INSERT INTO coupon_redemptions(coupon_id,customer_id,order_id,discount_amount,status) VALUES($1,$2,$3,$4,'reserved')", [quote.coupon.id, req.customer.id, orderId, quote.discount]);
            await client.query("UPDATE coupons SET usage_count=usage_count+1, updated_at=CURRENT_TIMESTAMP WHERE id=$1", [quote.coupon.id]);
        }
        await client.query("COMMIT");

        const frontendUrl = (process.env.FRONTEND_URL || "http://localhost:5173").split(",")[0].trim();
        const backendPublicUrl = String(process.env.BACKEND_PUBLIC_URL || "").replace(/\/$/, "");
        if (!backendPublicUrl && config.mode === "production") {
            throw new Error("Set BACKEND_PUBLIC_URL to your public HTTPS backend URL before enabling live payments.");
        }
        const orderMeta = {
            return_url: `${frontendUrl}/payment/result?payment_order_id=${orderId}`,
            payment_methods: CASHFREE_ALLOWED_METHODS,
        };
        if (backendPublicUrl) orderMeta.notify_url = `${backendPublicUrl}/api/payments/cashfree/webhook`;
        const cfOrder = await createCashfreeOrder({
            order_id: `SAI_${orderId}_${Date.now()}`,
            order_amount: total,
            order_currency: "INR",
            customer_details: {
                customer_id: String(req.customer.id),
                customer_name: name,
                customer_email: req.customer.email,
                customer_phone: phone.replace(/\D/g, "").slice(-10),
            },
            order_meta: orderMeta,
            order_note: `Sai Jewellery Store order ${orderId}`,
        }, config);
        await pool.query(
            `UPDATE customer_orders SET cashfree_order_id = $2, cashfree_payment_session_id = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [orderId, cfOrder.order_id, cfOrder.payment_session_id]
        );
        return res.status(201).json({
            success: true,
            order_id: orderId,
            payment_session_id: cfOrder.payment_session_id,
            cashfree_mode: config.mode,
        });
    } catch (error) {
        if (client) {
            try { await client.query("ROLLBACK"); } catch (_) { }
        }
        console.error("Cashfree create order error:", error.response?.data || error.message);
        if (orderId) {
            await pool.query(`UPDATE customer_orders SET payment_status = 'failed', status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND payment_status = 'pending'`, [orderId]).catch(() => { });
            await releaseCouponReservation(orderId).catch(() => {});
        }
        return res.status(400).json({ success: false, message: error.response?.data?.message || error.message || "Unable to start payment." });
    } finally {
        client.release();
    }
});

async function releaseCouponReservation(orderId) {
    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const result = await client.query("UPDATE coupon_redemptions SET status='released' WHERE order_id=$1 AND status='reserved' RETURNING coupon_id", [orderId]);
        if (result.rows[0]) await client.query("UPDATE coupons SET usage_count=GREATEST(usage_count-1,0) WHERE id=$1", [result.rows[0].coupon_id]);
        await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
}

// Cashfree signs the exact raw request body. Never trust browser payment callbacks.
app.post("/api/payments/cashfree/webhook", async (req, res) => {
    const { clientSecret } = cashfreeConfig();
    const signature = req.headers["x-webhook-signature"];
    const timestamp = req.headers["x-webhook-timestamp"];
    if (!clientSecret || !signature || !timestamp || !req.rawBody) {
        return res.status(400).send("Invalid webhook headers or configuration");
    }
    const expected = crypto.createHmac("sha256", clientSecret)
        .update(String(timestamp) + req.rawBody.toString("utf8"))
        .digest("base64");
    const a = Buffer.from(expected);
    const b = Buffer.from(String(signature));
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).send("Invalid webhook signature");
    }
    try {
        const event = req.body || {};
        const cfOrderId = event.data?.order?.order_id;
        const payment = event.data?.payment || {};
        const paymentStatus = payment.payment_status;
        if (cfOrderId && paymentStatus === "SUCCESS" && isCashfreeCodPayment(payment)) {
            const found = await pool.query(`SELECT id FROM customer_orders WHERE cashfree_order_id = $1`, [cfOrderId]);
            if (found.rows[0]) await markCashfreeOrderCod(found.rows[0].id);
        } else if (cfOrderId && paymentStatus === "SUCCESS") {
            const found = await pool.query(`SELECT id FROM customer_orders WHERE cashfree_order_id = $1`, [cfOrderId]);
            if (found.rows[0]) {
                await markCashfreeOrderPaid(found.rows[0].id, payment.cf_payment_id);
                await pool.query("UPDATE coupon_redemptions SET status='redeemed' WHERE order_id=$1 AND status='reserved'", [found.rows[0].id]);
            }
        } else if (cfOrderId && ["FAILED", "USER_DROPPED"].includes(paymentStatus)) {
            const failed = await pool.query(
                `UPDATE customer_orders SET payment_status = 'failed', updated_at = CURRENT_TIMESTAMP WHERE cashfree_order_id = $1 AND payment_status = 'pending' RETURNING id`,
                [cfOrderId]
            );
            if (failed.rows[0]) await releaseCouponReservation(failed.rows[0].id);
        }
        return res.status(200).json({ received: true });
    } catch (error) {
        console.error("Cashfree webhook processing error:", error.message);
        return res.status(500).json({ received: false });
    }
});

app.get("/api/payments/cashfree/status/:orderId", requireCustomerAuth, async (req, res) => {
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) return res.status(400).json({ success: false, message: "Invalid order." });
    try {
        const result = await pool.query(
            `SELECT id, cashfree_order_id, payment_status FROM customer_orders WHERE id = $1 AND customer_id = $2`,
            [orderId, req.customer.id]
        );
        const order = result.rows[0];
        if (!order) return res.status(404).json({ success: false, message: "Order not found." });
        if (order.payment_status !== "paid" && order.cashfree_order_id) {
            const config = cashfreeConfig();
            const response = await axios.get(`${config.baseUrl}/orders/${encodeURIComponent(order.cashfree_order_id)}/payments`, {
                headers: cashfreeHeaders(config), timeout: 15000,
            });
            const payments = Array.isArray(response.data) ? response.data : [];
            const successful = payments.find(p => p.payment_status === "SUCCESS" && !isCashfreeCodPayment(p));
            const codChosen = payments.find(p => p.payment_status === "SUCCESS" && isCashfreeCodPayment(p));
            const failed = payments.find(p => ["FAILED", "USER_DROPPED"].includes(p.payment_status));
            if (codChosen && !successful) {
                await markCashfreeOrderCod(orderId);
                order.payment_status = "unpaid";
            } else if (successful) {
                await markCashfreeOrderPaid(orderId, successful.cf_payment_id);
                await pool.query("UPDATE coupon_redemptions SET status='redeemed' WHERE order_id=$1 AND status='reserved'", [orderId]);
                order.payment_status = "paid";
            } else if (failed) {
                await pool.query("UPDATE customer_orders SET payment_status='failed', updated_at=CURRENT_TIMESTAMP WHERE id=$1 AND payment_status='pending'", [orderId]);
                await releaseCouponReservation(orderId);
                order.payment_status = "failed";
            }
        }
        return res.json({ success: true, order_id: orderId, payment_status: order.payment_status });
    } catch (error) {
        console.error("Cashfree status check error:", error.response?.data || error.message);
        return res.status(502).json({ success: false, message: "Unable to verify payment right now. Please refresh your orders shortly." });
    }
});

// ============================================================
// CUSTOMER ORDERS (order requests; online payment is not enabled)
// ============================================================
app.post("/api/orders", requireCustomerAuth, async (req, res) => {
    const items = req.body?.items;
    const phone = String(req.body?.phone || "").trim();
    const metadata = req.customer.user_metadata || {};
    const name = String(req.body?.name || metadata.full_name || metadata.name || "").trim();

    if (!Array.isArray(items) || items.length < 1 || items.length > 20) {
        return res.status(400).json({ success: false, message: "Add between 1 and 20 products to your order." });
    }
    if (name.length < 2 || name.length > 150 || !/^\+?[0-9][0-9\s-]{8,19}$/.test(phone)) {
        return res.status(400).json({ success: false, message: "Enter a valid name and phone number." });
    }

    const normalizedItems = [];
    const seen = new Set();
    for (const item of items) {
        const productId = Number(item?.product_id);
        const quantity = Number(item?.quantity);
        if (!Number.isInteger(productId) || productId <= 0 ||
            !Number.isInteger(quantity) || quantity < 1 || quantity > 10 ||
            seen.has(productId)) {
            return res.status(400).json({ success: false, message: "Each product must have a valid ID and quantity (1–10), with no duplicate product IDs." });
        }
        seen.add(productId);
        normalizedItems.push({ productId, quantity });
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        const priced = await priceCustomerItems(client, items, true);
        const orderLines = priced.lines.map(line => ({ ...line, unitPrice: line.unit }));
        const subtotal = priced.subtotal;
        const quote = await calculateCoupon(client, req.body?.coupon_code, req.customer.id, orderLines, subtotal, "cod", Boolean(req.body?.coupon_code));
        const total = quote.total;

        const orderResult = await client.query(
            `INSERT INTO customer_orders
                (customer_id, customer_email, customer_name, customer_phone, total_amount, coupon_id, coupon_code, discount_amount)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING id, status, payment_status, total_amount, discount_amount, coupon_code, created_at`,
            [req.customer.id, req.customer.email || null, name, phone, total, quote.coupon?.id || null, quote.coupon?.code || null, quote.discount]
        );
        const order = orderResult.rows[0];

        for (const line of orderLines) {
            await client.query(
                `INSERT INTO customer_order_items
                    (order_id, product_id, product_name, quantity, unit_price, line_total)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [order.id, line.product.id, line.product.name, line.quantity, line.unitPrice, line.lineTotal]
            );

            if (line.product.availability_type !== "custom_order" && !line.product.is_sample) {
                await client.query(
                    `UPDATE products
                     SET stock_quantity = stock_quantity - $1,
                         in_stock = CASE WHEN stock_quantity - $1 > 0 THEN 1 ELSE 0 END
                     WHERE id = $2`,
                    [line.quantity, line.product.id]
                );
            }
        }

        if (quote.coupon) {
            await client.query("INSERT INTO coupon_redemptions(coupon_id,customer_id,order_id,discount_amount,status) VALUES($1,$2,$3,$4,'redeemed')", [quote.coupon.id, req.customer.id, order.id, quote.discount]);
            await client.query("UPDATE coupons SET usage_count=usage_count+1, updated_at=CURRENT_TIMESTAMP WHERE id=$1", [quote.coupon.id]);
        }
        await client.query("COMMIT");
        res.status(201).json({
            success: true,
            order: {
                ...order,
                total_amount: Number(order.total_amount),
                items: orderLines.map((line) => ({
                    product_id: line.product.id,
                    name: line.product.name,
                    quantity: line.quantity,
                    unit_price: line.unitPrice,
                    line_total: line.lineTotal,
                })),
            },
            message: "Your order request has been received. The store will contact you to confirm it.",
        });
    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Create customer order error:", error);
        res.status(400).json({ success: false, message: error.message || "Unable to place order request." });
    } finally {
        client.release();
    }
});

app.get("/api/orders/mine", requireCustomerAuth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT o.id, o.status, o.payment_status, o.total_amount, o.discount_amount, o.coupon_code, o.created_at,
                    COALESCE(
                        json_agg(json_build_object(
                            'product_id', oi.product_id,
                            'name', oi.product_name,
                            'quantity', oi.quantity,
                            'unit_price', oi.unit_price,
                            'line_total', oi.line_total
                        )) FILTER (WHERE oi.id IS NOT NULL),
                        '[]'
                    ) AS items
             FROM customer_orders o
             LEFT JOIN customer_order_items oi ON oi.order_id = o.id
             WHERE o.customer_id = $1
             GROUP BY o.id
             ORDER BY o.created_at DESC`,
            [req.customer.id]
        );
        res.json({ success: true, orders: result.rows });
    } catch (error) {
        console.error("Load customer orders error:", error);
        res.status(500).json({ success: false, message: "Unable to load your orders." });
    }
});

// ============================================================
// HEALTH CHECK
// ============================================================
// Daily 24K gold rate history (last rate of each day) for the dashboard trend chart.
app.get("/api/gold-rates/history", async (req, res) => {
    try {
        const days = Math.min(Math.max(parseInt(req.query.days, 10) || 30, 2), 90);
        const result = await pool.query(
            `SELECT DISTINCT ON (d) d AS day, rate_per_gram AS rate
             FROM (
                 SELECT (fetched_at AT TIME ZONE 'Asia/Kolkata')::date AS d, rate_per_gram, fetched_at
                 FROM gold_rates
                 WHERE purity = '24K'
                   AND fetched_at >= CURRENT_TIMESTAMP - ($1::int * INTERVAL '1 day')
             ) t
             ORDER BY d, fetched_at DESC`,
            [days]
        );
        res.json({
            success: true,
            history: result.rows.map((r) => ({
                day: new Date(r.day).toISOString().slice(0, 10),
                rate: Number(r.rate),
            })),
        });
    } catch (error) {
        console.error("Gold rate history error:", error.message);
        res.status(500).json({ success: false, message: "Failed to load rate history" });
    }
});

app.get("/api/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");
        res.json({
            success: true,
            status: "healthy",
            database: "connected",
        });
    } catch (error) {
        console.error("Health check database probe failed:", error.message);
        res.status(503).json({
            success: false,
            status: "degraded",
            database: "unavailable",
        });
    }
});


// ============================================================
// HOME
// ============================================================

app.get(
    "/",
    (req, res) => {

        res.json({

            success:
                true,

            message:
                "AI Jewellery Store API is running"
        });
    }
);


// ============================================================
// ERROR HANDLERS
// ============================================================
app.use("/api", (req, res) => {
    res.status(404).json({ success: false, message: "API endpoint not found" });
});

app.use((error, req, res, next) => {
    console.error("Unhandled server error:", error.message);
    if (res.headersSent) return next(error);
    res.status(error.status || 500).json({
        success: false,
        message: "Internal server error",
    });
});

// ============================================================
// START SERVER
// ============================================================

const PORT =
    process.env.PORT || 5000;


app.listen(
    PORT,
    () => {

        console.log(
            `Backend server running on port ${PORT}`
        );
    }
);
