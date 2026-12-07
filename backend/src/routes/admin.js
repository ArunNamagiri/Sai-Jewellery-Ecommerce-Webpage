const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const { fromBuffer } = require("file-type");
const { requireAdminAuth: createAdminAuth } = require("../middleware/adminAuth");
const {
    isSupabaseConfigured,
    uploadBufferToSupabase,
    deleteFromSupabase,
} = require("../config/supabase");

// ============================================================
// ADMIN AUTH MIDDLEWARE
// ============================================================
// Expects:
// Authorization: Bearer <token>

// multer keeps uploaded files in memory; we stream them straight
// to Cloudinary instead of writing to local disk (see decision:
// the site is hosted across multiple devices, so local disk isn't
// reliable storage for photos).
const ALLOWED_IMAGE_TYPES = new Set([
    "image/jpeg",
    "image/png",
    "image/webp",
]);

const ALLOWED_EXTENSIONS = new Set([
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
]);

const upload = multer({
    storage: multer.memoryStorage(),

    limits: {
        fileSize: 8 * 1024 * 1024,
        files: 8,
    },

    fileFilter: (req, file, cb) => {
        const extension = require("path")
            .extname(file.originalname)
            .toLowerCase();

        if (
            !ALLOWED_IMAGE_TYPES.has(file.mimetype) ||
            !ALLOWED_EXTENSIONS.has(extension)
        ) {
            return cb(
                new Error(
                    "Only JPG, JPEG, PNG, and WebP images are allowed."
                )
            );
        }

        cb(null, true);
    },
});

const csvImportUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 3 * 1024 * 1024, files: 1 },
});

function parseCsvText(input) {
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;

    for (let i = 0; i < input.length; i += 1) {
        const char = input[i];
        if (quoted) {
            if (char === '"' && input[i + 1] === '"') {
                value += '"';
                i += 1;
            } else if (char === '"') {
                quoted = false;
            } else {
                value += char;
            }
        } else if (char === '"') {
            quoted = true;
        } else if (char === ",") {
            row.push(value);
            value = "";
        } else if (char === "\n") {
            row.push(value.replace(/\r$/, ""));
            if (row.some((cell) => cell.trim() !== "")) rows.push(row);
            row = [];
            value = "";
        } else {
            value += char;
        }
    }

    if (quoted) throw new Error("CSV contains an unclosed quoted field.");
    row.push(value.replace(/\r$/, ""));
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
    if (!rows.length) return [];

    const headers = rows.shift().map((header) => header.trim().toLowerCase());
    if (new Set(headers).size !== headers.length) {
        throw new Error("CSV contains duplicate column names.");
    }

    return rows.map((cells) => Object.fromEntries(
        headers.map((header, index) => [header, (cells[index] ?? "").trim()])
    ));
}

function handleUploadError(error, req, res, next) {
    if (error instanceof multer.MulterError) {
        if (error.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Each image must be 8 MB or smaller.",
            });
        }

        if (error.code === "LIMIT_FILE_COUNT") {
            return res.status(400).json({
                success: false,
                message: "You can upload a maximum of 8 images.",
            });
        }

        if (error.code === "LIMIT_UNEXPECTED_FILE") {
            return res.status(400).json({
                success: false,
                message: "Unexpected image upload.",
            });
        }

        return res.status(400).json({
            success: false,
            message: "Invalid image upload.",
        });
    }

    if (error) {
        return res.status(400).json({
            success: false,
            message: error.message || "Invalid image upload.",
        });
    }

    next();
}

async function validateUploadedImages(files) {
    const allowedTypes = new Set([
        "image/jpeg",
        "image/png",
        "image/webp",
    ]);

    for (const file of files || []) {
        const detected = await fromBuffer(file.buffer);

        if (!detected || !allowedTypes.has(detected.mime)) {
            throw new Error(
                "Invalid image file. Only real JPG, PNG, and WebP images are allowed."
            );
        }
    }
}


function validateProductInput(data, isUpdate = false) {
    const errors = [];

    const {
        name,
        metal_type,
        purity,
        weight_grams,
        making_charges,
        making_charge_mode,
        making_charge_per_gram,
        uses_default_making_charge,
        stone_price,
        in_stock,
    } = data || {};

    // Name
    if (!isUpdate || name !== undefined) {
        if (
            typeof name !== "string" ||
            name.trim().length < 2 ||
            name.trim().length > 150
        ) {
            errors.push("Name must be between 2 and 150 characters.");
        }
    }

    // Metal type
    if (!isUpdate || metal_type !== undefined) {
        if (!["gold", "silver"].includes(metal_type)) {
            errors.push("metal_type must be 'gold' or 'silver'.");
        }
    }

    // Numeric fields
    const numericFields = [
        ["weight_grams", weight_grams],
        ["making_charges", making_charges],
        ["making_charge_per_gram", making_charge_per_gram],
        ["stone_price", stone_price],
    ];

    for (const [field, value] of numericFields) {
        if (value !== undefined && value !== null && value !== "") {
            const number = Number(value);

            if (!Number.isFinite(number) || number < 0) {
                errors.push(`${field} must be a non-negative number.`);
            }
        }
    }

    // Making charge mode
    if (
        making_charge_mode !== undefined &&
        !["fixed", "per_gram"].includes(making_charge_mode)
    ) {
        errors.push(
            "making_charge_mode must be 'fixed' or 'per_gram'."
        );
    }

    // Default-rate selection
    if (
        uses_default_making_charge !== undefined &&
        !["true", "false", true, false].includes(
            uses_default_making_charge
        )
    ) {
        errors.push(
            "uses_default_making_charge must be true or false."
        );
    }

    // Purity
    if (purity !== undefined && purity !== null && purity !== "") {
        const normalizedPurity = String(purity).trim().toUpperCase();
        const validPurities = ["24K", "22K", "18K", "999", "925"];

        if (!validPurities.includes(normalizedPurity)) {
            errors.push(
                "purity must be one of 24K, 22K, 18K, 999, or 925."
            );
        }
    }

    // Stock
    if (in_stock !== undefined && in_stock !== null && in_stock !== "") {
        if (
            !["0", "1", 0, 1, true, false, "true", "false"].includes(in_stock)
        ) {
            errors.push("in_stock must be 0 or 1.");
        }
    }

    return errors;
}


module.exports = function createAdminRouter(pool) {
    const router = express.Router();
    const requireAdminAuth = createAdminAuth(pool);

    const adminLoginLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 10,
        standardHeaders: "draft-8",
        legacyHeaders: false,
        message: {
            success: false,
            message: "Too many login attempts. Please try again later.",
        },
    });

    // ============================================================
    // LOGIN
    // ============================================================

    router.post("/login", adminLoginLimiter, async (req, res) => {
        try {
            const { username, password } = req.body || {};

            if (!username || !password) {
                return res.status(400).json({
                    success: false,
                    message: "Username and password are required",
                });
            }

            if (!process.env.JWT_SECRET) {
                console.error("JWT_SECRET is not configured");
                return res.status(500).json({
                    success: false,
                    message: "Admin login is not configured on the server",
                });
            }

            // Fetch admin credentials from PostgreSQL.
            const result = await pool.query(
                `SELECT username, password_hash, session_version
                 FROM admin_users
                 WHERE username = $1`,
                [username]
            );

            if (result.rows.length === 0) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid username or password",
                });
            }

            const admin = result.rows[0];

            const passwordMatches = await bcrypt.compare(
                password,
                admin.password_hash
            );

            if (!passwordMatches) {
                return res.status(401).json({
                    success: false,
                    message: "Invalid username or password",
                });
            }

            const token = jwt.sign(
                {
                    username: admin.username,
                    role: "admin",
                    sessionVersion: admin.session_version,
                },
                process.env.JWT_SECRET,
                { expiresIn: "8h" }
            );

            res.json({
                success: true,
                token,
                username: admin.username,
            });

        } catch (error) {
            console.error("Admin login error:", error);
            res.status(500).json({
                success: false,
                message: "Login failed",
            });
        }
    });


    // ============================================================
    // CHANGE ADMIN PASSWORD
    // ============================================================
    router.put("/change-password", requireAdminAuth, async (req, res) => {
        try {
            const { currentPassword, newPassword } = req.body || {};

            if (
                typeof currentPassword !== "string" ||
                typeof newPassword !== "string" ||
                !currentPassword ||
                !newPassword
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Current password and new password are required",
                });
            }

            if (
                newPassword.length < 12 ||
                Buffer.byteLength(newPassword, "utf8") > 72
            ) {
                return res.status(400).json({
                    success: false,
                    message: "New password must be at least 12 characters and no more than 72 UTF-8 bytes",
                });
            }

            const result = await pool.query(
                `SELECT password_hash
                 FROM admin_users
                 WHERE username = $1`,
                [req.admin.username]
            );

            if (result.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Admin account not found",
                });
            }

            const currentMatches = await bcrypt.compare(
                currentPassword,
                result.rows[0].password_hash
            );

            if (!currentMatches) {
                return res.status(401).json({
                    success: false,
                    message: "Current password is incorrect",
                });
            }

            const samePassword = await bcrypt.compare(
                newPassword,
                result.rows[0].password_hash
            );

            if (samePassword) {
                return res.status(400).json({
                    success: false,
                    message: "New password must be different from the current password",
                });
            }

            const newHash = await bcrypt.hash(newPassword, 12);

            const updateResult = await pool.query(
                `UPDATE admin_users
                 SET password_hash = $1,
                     session_version = session_version + 1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE username = $2
                   AND password_hash = $3`,
                [newHash, req.admin.username, result.rows[0].password_hash]
            );

            if (updateResult.rowCount !== 1) {
                return res.status(409).json({
                    success: false,
                    message: "Password changed concurrently. Please log in again.",
                });
            }

            return res.json({
                success: true,
                message: "Password changed successfully. Please log in again.",
            });

        } catch (error) {
            console.error("Admin password change failed");
            return res.status(500).json({
                success: false,
                message: "Unable to change password",
            });
        }
    });


    // ============================================================
    // WHO AM I (used by the admin frontend to check a saved token
    // is still valid on page load)
    // ============================================================
    router.get("/me", requireAdminAuth, (req, res) => {
        res.json({ success: true, username: req.admin.username });
    });


    // ============================================================
    // ADMIN OVERVIEW — live database metrics for the owner portal
    // ============================================================
    router.get("/overview", requireAdminAuth, async (req, res) => {
        try {
            const [
                productsResult,
                enquiriesResult,
                ordersResult,
                revenueResult,
                lowStockResult,
                latestEnquiriesResult,
                latestOrdersResult,
            ] = await Promise.all([
                pool.query(`
                    SELECT
                        COUNT(*)::int AS total,
                        COUNT(*) FILTER (WHERE is_active = TRUE AND is_sample = FALSE)::int AS active
                    FROM products
                `),
                pool.query(`
                    SELECT
                        COUNT(*)::int AS total,
                        COUNT(*) FILTER (WHERE status = 'new')::int AS new
                    FROM customer_enquiries
                `),
                pool.query(`
                    SELECT
                        COUNT(*)::int AS total,
                        COUNT(*) FILTER (
                            WHERE status IN ('requested', 'confirmed', 'processing', 'ready')
                        )::int AS pending
                    FROM customer_orders
                `),
                pool.query(`
                    SELECT COALESCE(SUM(total_amount), 0)::numeric(14,2) AS paid_total
                    FROM customer_orders
                    WHERE LOWER(payment_status) = 'paid'
                `),
                pool.query(`
                    SELECT COUNT(*)::int AS total
                    FROM products
                    WHERE is_active = TRUE
                      AND is_sample = FALSE
                      AND availability_type = 'ready_stock'
                      AND COALESCE(stock_quantity, 0) <= 3
                `),
                pool.query(`
                    SELECT id, customer_name, customer_email, phone, message, status, created_at
                    FROM customer_enquiries
                    ORDER BY created_at DESC
                    LIMIT 5
                `),
                pool.query(`
                    SELECT id, customer_name, status, payment_status, total_amount, created_at
                    FROM customer_orders
                    ORDER BY created_at DESC
                    LIMIT 5
                `),
            ]);

            res.json({
                success: true,
                overview: {
                    products: productsResult.rows[0],
                    enquiries: enquiriesResult.rows[0],
                    orders: ordersResult.rows[0],
                    paid_revenue: revenueResult.rows[0].paid_total,
                    low_stock_products: lowStockResult.rows[0].total,
                },
                latest_enquiries: latestEnquiriesResult.rows,
                latest_orders: latestOrdersResult.rows,
            });
        } catch (error) {
            console.error("Admin overview query failed:", error.message);
            res.status(500).json({
                success: false,
                message: "Unable to load the admin overview. Check that the database migration has been applied.",
            });
        }
    });

    // ============================================================
    // LIST ALL PRODUCTS (both metals, including out-of-stock)
    // ============================================================
    router.get("/products", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT
                    p.*,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'id', pi.id,
                                'image_url', pi.image_url,
                                'sort_order', pi.sort_order
                            )
                            ORDER BY pi.sort_order, pi.id
                        ) FILTER (WHERE pi.id IS NOT NULL),
                        '[]'
                    ) AS images
                FROM products p
                LEFT JOIN product_images pi ON pi.product_id = p.id
                GROUP BY p.id
                ORDER BY p.created_at DESC
            `);

            res.json({ success: true, products: result.rows });

        } catch (error) {
            console.error("Admin list products error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to load products",
                error: error.message,
            });
        }
    });

    // ============================================================
    // CREATE PRODUCT (multipart/form-data, field name "images")
    // ============================================================

    router.post(
        "/products",
        requireAdminAuth,
        upload.array("images", 8),
        async (req, res) => {
            const client = await pool.connect();
            let transactionStarted = false;

            try {
                await validateUploadedImages(req.files);

                const validationErrors = validateProductInput(req.body);

                if (validationErrors.length > 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid product data",
                        errors: validationErrors,
                    });
                }

                const {
                    name,
                    category,
                    description,
                    metal_type,
                    purity,
                    weight_grams,
                    making_charges,
                    stone_price,
                    in_stock,
                    making_charge_mode,
                    making_charge_per_gram,
                    uses_default_making_charge,
                    sku,
                    craftsmanship_type,
                    availability_type,
                    stock_quantity,
                    is_sample,
                } = req.body;
                if (!name || !metal_type) {
                    return res.status(400).json({
                        success: false,
                        message: "Name and metal_type are required",
                    });
                }
                if (
                    making_charge_mode !== undefined &&
                    !["fixed", "per_gram"].includes(making_charge_mode)
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid making charge mode",
                    });
                }

                if (
                    making_charge_per_gram !== undefined &&
                    (
                        making_charge_per_gram === "" ||
                        !Number.isFinite(Number(making_charge_per_gram)) ||
                        Number(making_charge_per_gram) < 0
                    )
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Making charge per gram must be a non-negative number",
                    });
                }

                if (!["gold", "silver"].includes(metal_type)) {
                    return res.status(400).json({
                        success: false,
                        message: "metal_type must be 'gold' or 'silver'",
                    });
                }

                if (craftsmanship_type && !["handmade", "machine_made"].includes(craftsmanship_type)) {
                    return res.status(400).json({ success: false, message: "Invalid craftsmanship_type" });
                }
                if (availability_type && !["ready_stock", "custom_order"].includes(availability_type)) {
                    return res.status(400).json({ success: false, message: "Invalid availability_type" });
                }
                if (stock_quantity !== undefined && (!Number.isInteger(Number(stock_quantity)) || Number(stock_quantity) < 0)) {
                    return res.status(400).json({ success: false, message: "stock_quantity must be a non-negative integer" });
                }

                if (is_sample !== undefined && !["true", "false", true, false].includes(is_sample)) {
                    return res.status(400).json({ success: false, message: "is_sample must be true or false" });
                }

                await client.query("BEGIN");
                transactionStarted = true;

                const chargeMode = making_charge_mode || "per_gram";
                const useDefaultRate =
                    chargeMode === "per_gram" &&
                    (
                        uses_default_making_charge === undefined ||
                        uses_default_making_charge === "" ||
                        uses_default_making_charge === "true" ||
                        uses_default_making_charge === true
                    );

                const craftsmanship = craftsmanship_type || "machine_made";
                const availability = availability_type || "ready_stock";
                const quantity = stock_quantity === undefined || stock_quantity === ""
                    ? (Number(in_stock) > 0 ? 1 : 0)
                    : Number(stock_quantity);
                const sampleProduct = is_sample === true || is_sample === "true";

                const settingsResult = await client.query(
                    `SELECT setting_value
                     FROM store_settings
                     WHERE setting_key = 'default_making_charge_per_gram'`
                );

                const defaultRate = Number(
                    settingsResult.rows[0]?.setting_value ?? 500
                );

                const chargeRate = useDefaultRate
                    ? defaultRate
                    : Number(making_charge_per_gram ?? defaultRate);

                const insertResult = await client.query(
                    `
                    INSERT INTO products (
                        name,
                        category,
                        description,
                        metal_type,
                        purity,
                        weight_grams,
                        making_charges,
                        stone_price,
                        in_stock,
                        making_charge_mode,
                        making_charge_per_gram,
                        uses_default_making_charge,
                        sku,
                        craftsmanship_type,
                        availability_type,
                        stock_quantity,
                        is_sample
                    )
                    VALUES (
                        $1, $2, $3, $4, $5, $6,
                        $7, $8, $9, $10, $11, $12,
                        $13, $14, $15, $16, $17
                    )
                    RETURNING *
                    `,
                    [
                        name,
                        category || null,
                        description || null,
                        metal_type,
                        purity || null,
                        Number(weight_grams) || 0,
                        Number(making_charges) || 0,
                        Number(stone_price) || 0,
                        quantity > 0 ? 1 : 0,
                        chargeMode,
                        chargeRate,
                        useDefaultRate,
                        sku?.trim() || null,
                        craftsmanship,
                        availability,
                        quantity,
                        sampleProduct,
                    ]
                );

                const product = insertResult.rows[0];

                const uploadedImages = await uploadProductImages(
                    client,
                    product.id,
                    req.files
                );

                await client.query("COMMIT");
                transactionStarted = false;

                res.json({
                    success: true,
                    product: {
                        ...product,
                        images: uploadedImages,
                    },
                });

            } catch (error) {
                if (transactionStarted) {
                    await client.query("ROLLBACK");
                }

                console.error("Create product error:", error);

                res.status(500).json({
                    success: false,
                    message: "Failed to create product",
                    error: error.message,
                });

            } finally {
                client.release();
            }
        }
    );


    // ============================================================
    // BULK PRODUCT IMPORT (CSV, maximum 250 rows per upload)
    // ============================================================
    router.post(
        "/products/import",
        requireAdminAuth,
        csvImportUpload.single("file"),
        async (req, res) => {
            if (!req.file) {
                return res.status(400).json({ success: false, message: "Choose a CSV file to import." });
            }

            const client = await pool.connect();
            try {
                const csvText = req.file.buffer.toString("utf8").replace(/^\uFEFF/, "");
                const rows = parseCsvText(csvText);
                if (!rows.length) {
                    return res.status(400).json({ success: false, message: "The CSV has no product rows." });
                }
                if (rows.length > 250) {
                    return res.status(400).json({ success: false, message: "Import up to 250 products per CSV file." });
                }

                const settings = await client.query(
                    `SELECT setting_value FROM store_settings
                     WHERE setting_key = 'default_making_charge_per_gram'`
                );
                const defaultRate = Number(settings.rows[0]?.setting_value ?? 500);
                const requiredHeaders = ["name", "category", "metal_type", "purity", "weight_grams"];
                const missingHeaders = requiredHeaders.filter((key) => !(key in rows[0]));
                if (missingHeaders.length) {
                    return res.status(400).json({
                        success: false,
                        message: `Missing CSV columns: ${missingHeaders.join(", ")}`,
                    });
                }

                await client.query("BEGIN");
                let imported = 0;

                for (let index = 0; index < rows.length; index += 1) {
                    const item = rows[index];
                    const rowNumber = index + 2;
                    const metal = (item.metal_type || "gold").toLowerCase();
                    const mode = item.making_charge_mode || "per_gram";
                    const craftsmanship = item.craftsmanship_type || "machine_made";
                    const availability = item.availability_type || "ready_stock";
                    const quantity = item.stock_quantity === "" ? 0 : Number(item.stock_quantity);
                    const weight = Number(item.weight_grams || 0);
                    const makingRate = item.making_charge_per_gram === ""
                        ? defaultRate
                        : Number(item.making_charge_per_gram);
                    const useDefault = mode === "per_gram" &&
                        (item.uses_default_making_charge === undefined ||
                         item.uses_default_making_charge === "" ||
                         item.uses_default_making_charge.toLowerCase() === "true");
                    const isSample = (item.is_sample || "false").toLowerCase() === "true";

                    if (!item.name || item.name.length > 150 ||
                        !["gold", "silver"].includes(metal) ||
                        !["fixed", "per_gram"].includes(mode) ||
                        !["handmade", "machine_made"].includes(craftsmanship) ||
                        !["ready_stock", "custom_order"].includes(availability) ||
                        !Number.isFinite(weight) || weight < 0 ||
                        !Number.isInteger(quantity) || quantity < 0 ||
                        !Number.isFinite(makingRate) || makingRate < 0 ||
                        !Number.isFinite(Number(item.making_charges || 0)) || Number(item.making_charges || 0) < 0 ||
                        !Number.isFinite(Number(item.stone_price || 0)) || Number(item.stone_price || 0) < 0 ||
                        (item.purity && !["24K", "22K", "18K", "999", "925"].includes(item.purity.toUpperCase()))) {
                        throw new Error(`Invalid product data on CSV row ${rowNumber}. Check name, metal_type, charge mode, craftsmanship, availability, weight, stock quantity and making charge.`);
                    }

                    const result = await client.query(
                        `INSERT INTO products (
                            name, category, description, metal_type, purity,
                            weight_grams, making_charges, stone_price, in_stock,
                            making_charge_mode, making_charge_per_gram, uses_default_making_charge,
                            sku, craftsmanship_type, availability_type, stock_quantity, is_sample
                         ) VALUES (
                            $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17
                         ) RETURNING id`,
                        [
                            item.name, item.category || null, item.description || null,
                            metal, item.purity || (metal === "silver" ? "925" : "22K"),
                            weight, Number(item.making_charges || 0), Number(item.stone_price || 0),
                            quantity > 0 ? 1 : 0, mode, useDefault ? defaultRate : makingRate,
                            useDefault, item.sku || null, craftsmanship, availability,
                            quantity, isSample,
                        ]
                    );

                    if (item.image_url) {
                        let imageUrl;
                        try { imageUrl = new URL(item.image_url); } catch { throw new Error(`Invalid image_url on CSV row ${rowNumber}.`); }
                        if (imageUrl.protocol !== "https:") {
                            throw new Error(`image_url must use HTTPS on CSV row ${rowNumber}.`);
                        }
                        await client.query(
                            `INSERT INTO product_images (product_id, image_url, sort_order)
                             VALUES ($1, $2, 0)`,
                            [result.rows[0].id, imageUrl.toString()]
                        );
                    }
                    imported += 1;
                }

                await client.query("COMMIT");
                res.status(201).json({ success: true, imported, message: `${imported} products imported successfully.` });
            } catch (error) {
                await client.query("ROLLBACK");
                console.error("Bulk product import error:", error);
                res.status(400).json({ success: false, message: error.message || "Product import failed." });
            } finally {
                client.release();
            }
        }
    );

    // ============================================================
    // UPDATE PRODUCT (fields + optionally append new images)
    // ============================================================
    router.put(
        "/products/:id",
        requireAdminAuth,
        upload.array("images", 8),
        async (req, res) => {
            const client = await pool.connect();

            try {
                await validateUploadedImages(req.files);

                const id = Number(req.params.id);

                if (!Number.isInteger(id)) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid product ID",
                    });
                }

                const {
                    name,
                    category,
                    description,
                    metal_type,
                    purity,
                    weight_grams,
                    making_charges,
                    stone_price,
                    in_stock,
                    making_charge_mode,
                    making_charge_per_gram,
                    uses_default_making_charge,
                    sku,
                    craftsmanship_type,
                    availability_type,
                    stock_quantity,
                    is_sample,
                } = req.body;

                const validationErrors = validateProductInput(req.body, true);
                if (validationErrors.length > 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid product data",
                        errors: validationErrors,
                    });
                }

                if (craftsmanship_type !== undefined && !["handmade", "machine_made"].includes(craftsmanship_type)) {
                    return res.status(400).json({ success: false, message: "Invalid craftsmanship_type" });
                }
                if (availability_type !== undefined && !["ready_stock", "custom_order"].includes(availability_type)) {
                    return res.status(400).json({ success: false, message: "Invalid availability_type" });
                }
                if (stock_quantity !== undefined && (!Number.isInteger(Number(stock_quantity)) || Number(stock_quantity) < 0)) {
                    return res.status(400).json({ success: false, message: "stock_quantity must be a non-negative integer" });
                }

                if (is_sample !== undefined && !["true", "false", true, false].includes(is_sample)) {
                    return res.status(400).json({ success: false, message: "is_sample must be true or false" });
                }

                await client.query("BEGIN");
                const settingsResult = await client.query(
                    `SELECT setting_value
     FROM store_settings
     WHERE setting_key = 'default_making_charge_per_gram'`
                );

                const defaultRate = Number(
                    settingsResult.rows[0]?.setting_value ?? 500
                );

                const useDefaultRate =
                    making_charge_mode === "fixed"
                        ? false
                        : uses_default_making_charge === true ||
                          uses_default_making_charge === "true";

                const chargeRate = useDefaultRate
                    ? defaultRate
                    : making_charge_per_gram !== undefined
                        ? Number(making_charge_per_gram)
                        : null;

                const chargeMode = making_charge_mode === "fixed"
                    ? "fixed"
                    : making_charge_mode === "per_gram"
                        ? "per_gram"
                        : null;

                const useDefaultValue = making_charge_mode === "fixed"
                    ? false
                    : uses_default_making_charge !== undefined
                        ? useDefaultRate
                        : null;

                const updateResult = await client.query(
                    `
                    UPDATE products SET
                        name = COALESCE($1, name),
                        category = COALESCE($2, category),
                        description = COALESCE($3, description),
                        metal_type = COALESCE($4, metal_type),
                        purity = COALESCE($5, purity),
                        weight_grams = COALESCE($6, weight_grams),
                        making_charges = COALESCE($7, making_charges),
                        stone_price = COALESCE($8, stone_price),
                        making_charge_mode = COALESCE($10, making_charge_mode),
                        making_charge_per_gram = COALESCE($11, making_charge_per_gram),
                        uses_default_making_charge = COALESCE($12, uses_default_making_charge),
                        sku = COALESCE($13, sku),
                        craftsmanship_type = COALESCE($14, craftsmanship_type),
                        availability_type = COALESCE($15, availability_type),
                        stock_quantity = COALESCE($16, stock_quantity),
                        is_sample = COALESCE($17, is_sample),
                        in_stock = CASE
                            WHEN $16::integer IS NOT NULL THEN CASE WHEN $16::integer > 0 THEN 1 ELSE 0 END
                            ELSE COALESCE($9, in_stock)
                        END
                    WHERE id = $18
                    RETURNING *
                    `,
                    [
                        name ?? null,
                        category ?? null,
                        description ?? null,
                        metal_type ?? null,
                        purity ?? null,
                        weight_grams !== undefined ? Number(weight_grams) : null,
                        making_charges !== undefined ? Number(making_charges) : null,
                        stone_price !== undefined ? Number(stone_price) : null,
                        in_stock !== undefined ? Number(in_stock) : null,
                        chargeMode,
                        chargeRate,
                        useDefaultValue,
                        sku !== undefined ? (sku.trim() || null) : null,
                        craftsmanship_type ?? null,
                        availability_type ?? null,
                        stock_quantity !== undefined ? Number(stock_quantity) : null,
                        is_sample !== undefined ? (is_sample === true || is_sample === "true") : null,
                        id,
                    ]
                );

                if (updateResult.rows.length === 0) {
                    await client.query("ROLLBACK");
                    return res.status(404).json({
                        success: false,
                        message: "Product not found",
                    });
                }

                const product = updateResult.rows[0];

                if (req.files && req.files.length > 0) {
                    await uploadProductImages(client, product.id, req.files);
                }

                const imagesResult = await client.query(
                    `SELECT id, image_url, sort_order
                     FROM product_images
                     WHERE product_id = $1
                     ORDER BY sort_order, id`,
                    [product.id]
                );

                await client.query("COMMIT");

                res.json({
                    success: true,
                    product: { ...product, images: imagesResult.rows },
                });

            } catch (error) {
                await client.query("ROLLBACK");
                console.error("Update product error:", error);
                res.status(500).json({
                    success: false,
                    message: "Failed to update product",
                    error: error.message,
                });
            } finally {
                client.release();
            }
        }
    );

    // ============================================================
    // DELETE A SINGLE PRODUCT IMAGE
    // ============================================================
    router.delete(
        "/products/:id/images/:imageId",
        requireAdminAuth,
        async (req, res) => {
            try {
                const { id, imageId } = req.params;

                const result = await pool.query(
                    `DELETE FROM product_images
                     WHERE id = $1 AND product_id = $2
                     RETURNING storage_path`,
                    [imageId, id]
                );

                if (result.rows.length === 0) {
                    return res.status(404).json({
                        success: false,
                        message: "Image not found",
                    });
                }

                if (result.rows[0].storage_path) {
                    await deleteFromSupabase(result.rows[0].storage_path);
                }

                res.json({ success: true });

            } catch (error) {
                console.error("Delete image error:", error);
                res.status(500).json({
                    success: false,
                    message: "Failed to delete image",
                    error: error.message,
                });
            }
        }
    );

    // ============================================================
    // DELETE PRODUCT (cascades to product_images rows; also
    // removes the photos from Cloudinary so storage doesn't leak)
    // ============================================================
    router.delete("/products/:id", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isInteger(id)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid product ID",
                });
            }

            const imagesResult = await pool.query(
                `SELECT storage_path FROM product_images WHERE product_id = $1`,
                [id]
            );

            const deleteResult = await pool.query(
                `DELETE FROM products WHERE id = $1 RETURNING id`,
                [id]
            );

            if (deleteResult.rows.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found",
                });
            }

            for (const row of imagesResult.rows) {
                if (row.storage_path) {
                    await deleteFromSupabase(row.storage_path);
                }
            }

            res.json({ success: true });

        } catch (error) {
            console.error("Delete product error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to delete product",
                error: error.message,
            });
        }
    });

    // ============================================================
    // CUSTOMER ENQUIRIES
    // ============================================================
    router.get("/enquiries", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT id, customer_name, phone, message, product_id,
                       status, created_at, updated_at
                FROM customer_enquiries
                ORDER BY CASE WHEN status = 'new' THEN 0 ELSE 1 END, created_at DESC
            `);
            res.json({ success: true, enquiries: result.rows });
        } catch (error) {
            console.error("Admin list enquiries error:", error);
            res.status(500).json({ success: false, message: "Failed to load enquiries", error: error.message });
        }
    });

    router.patch("/enquiries/:id", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const status = String(req.body?.status || "").trim().toLowerCase();
            const allowedStatuses = ["new", "contacted", "follow-up", "completed"];
            if (!Number.isInteger(id) || !allowedStatuses.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid enquiry id or status" });
            }
            const result = await pool.query(
                `UPDATE customer_enquiries
                 SET status = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2
                 RETURNING *`,
                [status, id]
            );
            if (!result.rowCount) {
                return res.status(404).json({ success: false, message: "Enquiry not found" });
            }
            res.json({ success: true, enquiry: result.rows[0] });
        } catch (error) {
            console.error("Update enquiry error:", error);
            res.status(500).json({ success: false, message: "Failed to update enquiry" });
        }
    });

    router.delete("/enquiries/:id", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id);
            if (!Number.isInteger(id)) {
                return res.status(400).json({ success: false, message: "Invalid enquiry id" });
            }
            const result = await pool.query("DELETE FROM customer_enquiries WHERE id = $1 RETURNING id", [id]);
            if (!result.rowCount) {
                return res.status(404).json({ success: false, message: "Enquiry not found" });
            }
            res.json({ success: true });
        } catch (error) {
            console.error("Delete enquiry error:", error);
            res.status(500).json({ success: false, message: "Failed to delete enquiry" });
        }
    });

    // ============================================================
    // COUPON MANAGEMENT
    // ============================================================
    const couponFields = `
        code, description, discount_type, discount_value, max_discount,
        min_order_amount, usage_limit, per_customer_limit, first_order_only,
        applicable_metal, applicable_categories, allow_cod, starts_at,
        expires_at, is_active`;

    router.get("/coupons", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(`
                SELECT c.*,
                       COUNT(DISTINCT r.id) FILTER (WHERE r.status = 'redeemed')::int AS redemption_count,
                       COALESCE(SUM(r.discount_amount) FILTER (WHERE r.status = 'redeemed'), 0)::numeric(12,2) AS total_discount
                FROM coupons c
                LEFT JOIN coupon_redemptions r ON r.coupon_id = c.id
                GROUP BY c.id
                ORDER BY c.created_at DESC`);
            res.json({ success: true, coupons: result.rows });
        } catch (error) {
            console.error("Admin coupons list error:", error.message);
            res.status(500).json({ success: false, message: "Unable to load coupons." });
        }
    });

    router.post("/coupons", requireAdminAuth, async (req, res) => {
        try {
            const b = req.body || {};
            const code = String(b.code || "").trim().toUpperCase();
            const type = String(b.discount_type || "");
            const value = Number(b.discount_value);
            const max = b.max_discount === "" || b.max_discount == null ? null : Number(b.max_discount);
            const minimum = Number(b.min_order_amount || 0);
            const usage = b.usage_limit === "" || b.usage_limit == null ? null : Number(b.usage_limit);
            const perCustomer = Number(b.per_customer_limit || 1);
            const metal = String(b.applicable_metal || "all");
            const categories = Array.isArray(b.applicable_categories) ? b.applicable_categories.map(x => String(x).trim()).filter(Boolean) : [];
            if (!/^[A-Z0-9_-]{3,50}$/.test(code) || !["percentage", "fixed"].includes(type) || !Number.isFinite(value) || value <= 0 || (type === "percentage" && value > 100) || !Number.isFinite(minimum) || minimum < 0 || (max !== null && (!Number.isFinite(max) || max < 0)) || (usage !== null && (!Number.isInteger(usage) || usage < 0)) || !Number.isInteger(perCustomer) || perCustomer < 1 || !["all", "gold", "silver"].includes(metal)) {
                return res.status(400).json({ success: false, message: "Please check the coupon code, discount and limit values." });
            }
            const values = [code, String(b.description || "").trim() || null, type, value, max, minimum, usage, perCustomer, Boolean(b.first_order_only), metal, categories, b.allow_cod !== false, b.starts_at || null, b.expires_at || null, b.is_active !== false];
            const result = await pool.query(`INSERT INTO coupons (${couponFields}) VALUES (${values.map((_, i) => `$${i + 1}`).join(",")}) RETURNING *`, values);
            res.status(201).json({ success: true, coupon: result.rows[0] });
        } catch (error) {
            if (error.code === "23505") return res.status(409).json({ success: false, message: "That coupon code already exists." });
            console.error("Create coupon error:", error.message);
            res.status(500).json({ success: false, message: "Unable to create coupon." });
        }
    });

    router.put("/coupons/:id", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id); const b = req.body || {};
            const code = String(b.code || "").trim().toUpperCase();
            const type = String(b.discount_type || ""); const value = Number(b.discount_value);
            const max = b.max_discount === "" || b.max_discount == null ? null : Number(b.max_discount);
            const minimum = Number(b.min_order_amount || 0);
            const usage = b.usage_limit === "" || b.usage_limit == null ? null : Number(b.usage_limit);
            const perCustomer = Number(b.per_customer_limit || 1); const metal = String(b.applicable_metal || "all");
            const categories = Array.isArray(b.applicable_categories) ? b.applicable_categories.map(x => String(x).trim()).filter(Boolean) : [];
            if (!Number.isInteger(id) || !/^[A-Z0-9_-]{3,50}$/.test(code) || !["percentage", "fixed"].includes(type) || !Number.isFinite(value) || value <= 0 || (type === "percentage" && value > 100) || !Number.isFinite(minimum) || minimum < 0 || (max !== null && (!Number.isFinite(max) || max < 0)) || (usage !== null && (!Number.isInteger(usage) || usage < 0)) || !Number.isInteger(perCustomer) || perCustomer < 1 || !["all", "gold", "silver"].includes(metal)) return res.status(400).json({ success: false, message: "Invalid coupon details." });
            const result = await pool.query(`UPDATE coupons SET code=$1, description=$2, discount_type=$3, discount_value=$4, max_discount=$5, min_order_amount=$6, usage_limit=$7, per_customer_limit=$8, first_order_only=$9, applicable_metal=$10, applicable_categories=$11, allow_cod=$12, starts_at=$13, expires_at=$14, updated_at=CURRENT_TIMESTAMP WHERE id=$15 RETURNING *`, [code, String(b.description || "").trim() || null, type, value, max, minimum, usage, perCustomer, Boolean(b.first_order_only), metal, categories, b.allow_cod !== false, b.starts_at || null, b.expires_at || null, id]);
            if (!result.rowCount) return res.status(404).json({ success: false, message: "Coupon not found." });
            res.json({ success: true, coupon: result.rows[0] });
        } catch (error) {
            if (error.code === "23505") return res.status(409).json({ success: false, message: "That coupon code already exists." });
            console.error("Update coupon error:", error.message);
            res.status(500).json({ success: false, message: "Unable to update coupon." });
        }
    });

    router.patch("/coupons/:id/status", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || typeof req.body?.is_active !== "boolean") return res.status(400).json({ success: false, message: "Invalid coupon status." });
        try {
            const result = await pool.query("UPDATE coupons SET is_active=$1, updated_at=CURRENT_TIMESTAMP WHERE id=$2 RETURNING id,is_active", [req.body.is_active, id]);
            if (!result.rowCount) return res.status(404).json({ success: false, message: "Coupon not found." });
            res.json({ success: true, coupon: result.rows[0] });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to update coupon status." }); }
    });

    router.delete("/coupons/:id", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid coupon ID." });
        try {
            const used = await pool.query("SELECT 1 FROM coupon_redemptions WHERE coupon_id=$1 LIMIT 1", [id]);
            if (used.rowCount) return res.status(409).json({ success: false, message: "This coupon has redemption history. Deactivate it instead of deleting it." });
            const result = await pool.query("DELETE FROM coupons WHERE id=$1 RETURNING id", [id]);
            if (!result.rowCount) return res.status(404).json({ success: false, message: "Coupon not found." });
            res.json({ success: true });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to delete coupon." }); }
    });

    router.get("/coupons/:id/redemptions", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid coupon ID." });
        try {
            const result = await pool.query(`SELECT r.id,r.customer_id,r.order_id,r.discount_amount,r.status,r.redeemed_at,o.customer_name,o.customer_email,o.customer_phone FROM coupon_redemptions r LEFT JOIN customer_orders o ON o.id=r.order_id WHERE r.coupon_id=$1 ORDER BY r.redeemed_at DESC LIMIT 200`, [id]);
            res.json({ success: true, redemptions: result.rows });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to load redemption history." }); }
    });

    router.get("/coupons/customers/search", requireAdminAuth, async (req, res) => {
        const q = String(req.query.q || "").trim();
        if (q.length < 2) return res.json({ success: true, customers: [] });
        try {
            const result = await pool.query(`
                SELECT customer_id, MAX(customer_name) AS customer_name,
                       MAX(customer_email) AS customer_email, MAX(customer_phone) AS customer_phone
                FROM (
                    SELECT customer_id, customer_name, customer_email, customer_phone, created_at
                    FROM customer_orders
                    UNION ALL
                    SELECT customer_id, customer_name, customer_email, phone AS customer_phone, created_at
                    FROM customer_enquiries WHERE customer_id IS NOT NULL
                ) customer_records
                WHERE customer_id IS NOT NULL
                  AND (customer_name ILIKE $1 OR customer_email ILIKE $1 OR customer_phone ILIKE $1)
                GROUP BY customer_id
                ORDER BY MAX(created_at) DESC
                LIMIT 30`, [`%${q}%`]);
            res.json({ success: true, customers: result.rows });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to search customers." }); }
    });

    router.post("/coupons/:id/assign", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id); const customerId = String(req.body?.customer_id || "");
        if (!Number.isInteger(id) || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(customerId)) return res.status(400).json({ success: false, message: "Select a valid customer." });
        try {
            const admin = await pool.query("SELECT id FROM admin_users WHERE username=$1", [req.admin.username]);
            const result = await pool.query(`INSERT INTO customer_coupons(customer_id,coupon_id,assigned_by) VALUES($1,$2,$3) ON CONFLICT(customer_id,coupon_id) DO NOTHING RETURNING id`, [customerId,id,admin.rows[0]?.id || null]);
            res.status(201).json({ success: true, assigned: result.rowCount > 0 });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to assign coupon." }); }
    });

    router.get("/coupons/:id/assignments", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid coupon ID." });
        try {
            const result = await pool.query(`SELECT cc.customer_id, cc.assigned_at, o.customer_name, o.customer_email, o.customer_phone FROM customer_coupons cc LEFT JOIN LATERAL (SELECT customer_name,customer_email,customer_phone FROM customer_orders WHERE customer_id=cc.customer_id ORDER BY created_at DESC LIMIT 1) o ON TRUE WHERE cc.coupon_id=$1 ORDER BY cc.assigned_at DESC`, [id]);
            res.json({ success: true, assignments: result.rows });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to load coupon assignments." }); }
    });

    router.delete("/coupons/:id/assign/:customerId", requireAdminAuth, async (req, res) => {
        const id = Number(req.params.id); const customerId = String(req.params.customerId || "");
        if (!Number.isInteger(id)) return res.status(400).json({ success: false, message: "Invalid coupon ID." });
        try {
            await pool.query("DELETE FROM customer_coupons WHERE coupon_id=$1 AND customer_id=$2", [id,customerId]);
            res.json({ success: true });
        } catch (error) { res.status(500).json({ success: false, message: "Unable to revoke coupon assignment." }); }
    });

    // ============================================================
    // CUSTOMER ORDERS
    // ============================================================
    router.get("/orders", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT o.id, o.customer_email, o.customer_name, o.customer_phone,
                        o.status, o.payment_status, o.total_amount, o.discount_amount, o.coupon_code, o.created_at,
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
                 GROUP BY o.id
                 ORDER BY o.created_at DESC`
            );
            res.json({ success: true, orders: result.rows });
        } catch (error) {
            console.error("Admin list orders error:", error);
            res.status(500).json({ success: false, message: "Failed to load orders" });
        }
    });

    router.patch("/orders/:id/status", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const status = String(req.body?.status || "").trim().toLowerCase();
            const allowed = ["requested", "confirmed", "processing", "shipped", "delivered", "cancelled"];
            if (!Number.isInteger(id) || !allowed.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid order ID or status" });
            }
            const result = await pool.query(
                `UPDATE customer_orders
                 SET status = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2
                 RETURNING id, status, payment_status, total_amount, updated_at`,
                [status, id]
            );
            if (!result.rowCount) {
                return res.status(404).json({ success: false, message: "Order not found" });
            }
            if (status === "cancelled") {
                const released = await pool.query("UPDATE coupon_redemptions SET status='released' WHERE order_id=$1 AND status IN ('reserved','redeemed') RETURNING coupon_id", [id]);
                if (released.rows[0]) await pool.query("UPDATE coupons SET usage_count=GREATEST(usage_count-1,0) WHERE id=$1", [released.rows[0].coupon_id]);
            }
            res.json({ success: true, order: result.rows[0] });
        } catch (error) {
            console.error("Update order status error:", error);
            res.status(500).json({ success: false, message: "Failed to update order status" });
        }
    });

    // Admin-only payment reconciliation. COD remains unpaid until payment is actually collected.
    router.patch("/orders/:id/payment-status", requireAdminAuth, async (req, res) => {
        try {
            const id = Number(req.params.id);
            const paymentStatus = String(req.body?.payment_status || "").trim().toLowerCase();
            const allowed = ["unpaid", "pending", "paid", "failed", "refunded"];
            if (!Number.isInteger(id) || !allowed.includes(paymentStatus)) {
                return res.status(400).json({ success: false, message: "Invalid order ID or payment status" });
            }
            const result = await pool.query(
                `UPDATE customer_orders
                 SET payment_status = $1::varchar,
                     paid_at = CASE WHEN $1::text = 'paid' THEN COALESCE(paid_at, CURRENT_TIMESTAMP)
                                    WHEN $1::text IN ('unpaid', 'pending', 'failed') THEN NULL
                                    ELSE paid_at END,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2
                 RETURNING id, status, payment_status, total_amount, paid_at, updated_at`,
                [paymentStatus, id]
            );
            if (!result.rowCount) return res.status(404).json({ success: false, message: "Order not found" });
            res.json({ success: true, order: result.rows[0] });
        } catch (error) {
            console.error("Update order payment status error:", error);
            res.status(500).json({ success: false, message: "Failed to update payment status" });
        }
    });

    // ============================================================
    // SILVER RATE — owner enters this manually (no external API)
    // ============================================================
    router.get("/silver-rate", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT purity, rate_per_gram, updated_at FROM silver_rates`
            );

            const rates = {};
            for (const row of result.rows) {
                rates[row.purity] = Number(row.rate_per_gram);
            }

            res.json({
                success: true,
                rate_999: rates["999"] ?? 0,
                rate_925: rates["925"] ?? 0,
            });

        } catch (error) {
            console.error("Get silver rate error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to load silver rate",
                error: error.message,
            });
        }
    });

    router.put("/silver-rate", requireAdminAuth, async (req, res) => {
        try {
            const { rate_999, rate_925 } = req.body || {};

            if (
                !Number.isFinite(Number(rate_999)) ||
                !Number.isFinite(Number(rate_925))
            ) {
                return res.status(400).json({
                    success: false,
                    message: "rate_999 and rate_925 must both be numbers",
                });
            }

            await pool.query(
                `
                INSERT INTO silver_rates (purity, rate_per_gram, updated_at)
                VALUES
                    ('999', $1, CURRENT_TIMESTAMP),
                    ('925', $2, CURRENT_TIMESTAMP)
                ON CONFLICT (purity) DO UPDATE
                SET rate_per_gram = EXCLUDED.rate_per_gram,
                    updated_at = CURRENT_TIMESTAMP
                `,
                [Number(rate_999), Number(rate_925)]
            );

            res.json({ success: true, rate_999: Number(rate_999), rate_925: Number(rate_925) });

        } catch (error) {
            console.error("Update silver rate error:", error);
            res.status(500).json({
                success: false,
                message: "Failed to update silver rate",
                error: error.message,
            });
        }
    });

    // ============================================================
    // GLOBAL MAKING CHARGE SETTINGS
    // ============================================================
    router.get("/making-charge", requireAdminAuth, async (req, res) => {
        try {
            const result = await pool.query(
                `SELECT setting_value, updated_at
                 FROM store_settings
                 WHERE setting_key = 'default_making_charge_per_gram'`
            );
            res.json({
                success: true,
                default_making_charge_per_gram: Number(result.rows[0]?.setting_value ?? 500),
                updated_at: result.rows[0]?.updated_at ?? null,
            });
        } catch (error) {
            console.error("Get making charge setting error:", error);
            res.status(500).json({ success: false, message: "Failed to load making charge setting" });
        }
    });

    router.put("/making-charge", requireAdminAuth, async (req, res) => {
        const rate = Number(req.body?.default_making_charge_per_gram);
        if (!Number.isFinite(rate) || rate < 0) {
            return res.status(400).json({
                success: false,
                message: "default_making_charge_per_gram must be a non-negative number",
            });
        }

        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            await client.query(
                `INSERT INTO store_settings (setting_key, setting_value, updated_at)
                 VALUES ('default_making_charge_per_gram', $1, CURRENT_TIMESTAMP)
                 ON CONFLICT (setting_key) DO UPDATE
                 SET setting_value = EXCLUDED.setting_value, updated_at = CURRENT_TIMESTAMP`,
                [rate]
            );
            const updated = await client.query(
                `UPDATE products
                 SET making_charge_per_gram = $1
                 WHERE making_charge_mode = 'per_gram'
                   AND uses_default_making_charge = TRUE`,
                [rate]
            );
            await client.query("COMMIT");
            res.json({
                success: true,
                default_making_charge_per_gram: rate,
                updated_following_products: updated.rowCount,
            });
        } catch (error) {
            await client.query("ROLLBACK");
            console.error("Update making charge setting error:", error);
            res.status(500).json({ success: false, message: "Failed to update making charge setting" });
        } finally {
            client.release();
        }
    });

    router.put("/making-charge/apply-all", requireAdminAuth, async (req, res) => {
        if (req.body?.confirm !== true) {
            return res.status(400).json({
                success: false,
                message: "Explicit confirmation is required to overwrite all product rates",
            });
        }

        const client = await pool.connect();
        try {
            await client.query("BEGIN");
            const setting = await client.query(
                `SELECT setting_value FROM store_settings
                 WHERE setting_key = 'default_making_charge_per_gram' FOR UPDATE`
            );
            const rate = Number(setting.rows[0]?.setting_value ?? 500);
            const updated = await client.query(
                `UPDATE products
                 SET making_charge_mode = 'per_gram',
                     making_charge_per_gram = $1,
                     uses_default_making_charge = TRUE`,
                [rate]
            );
            await client.query("COMMIT");
            res.json({
                success: true,
                applied_rate: rate,
                updated_products: updated.rowCount,
            });
        } catch (error) {
            await client.query("ROLLBACK");
            console.error("Apply making charge to all products error:", error);
            res.status(500).json({ success: false, message: "Failed to apply making charge to all products" });
        } finally {
            client.release();
        }
    });

    // ============================================================
    // HELPER — upload files to Cloudinary + insert product_images rows
    // ============================================================
    async function uploadProductImages(client, productId, files) {
        if (!files || files.length === 0) {
            return [];
        }

        if (!isSupabaseConfigured) {
            console.error(
                "Supabase Storage is not configured — skipping image upload."
            );
            return [];
        }

        const existingCountResult = await client.query(
            `SELECT COUNT(*)::int AS count
         FROM product_images
         WHERE product_id = $1`,
            [productId]
        );

        let sortOrder = existingCountResult.rows[0].count;

        const inserted = [];

        for (const file of files) {
            const { url, path } = await uploadBufferToSupabase(
                file.buffer,
                file.originalname,
                `products/${productId}`
            );

            const result = await client.query(
                `
            INSERT INTO product_images
                (product_id, image_url, storage_path, sort_order)
            VALUES
                ($1, $2, $3, $4)
            RETURNING id, image_url, storage_path, sort_order
            `,
                [productId, url, path, sortOrder]
            );

            inserted.push(result.rows[0]);

            sortOrder++;
        }

        return inserted;
    }

    return router;
};