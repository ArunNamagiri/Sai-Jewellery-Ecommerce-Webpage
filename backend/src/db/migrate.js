require("dotenv").config();
const { Pool } = require("pg");

// ============================================================
// MIGRATION SCRIPT
// ============================================================
// Run once (and again after pulling this update, on every
// device/host you deploy to) with:
//
//   node src/db/migrate.js
//
// Safe to re-run — every statement uses IF NOT EXISTS.

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== "false" },
});

async function migrate() {
    console.log("Running migration against Supabase PostgreSQL...");

    // ------------------------------------------------------
    // PRODUCTS (created here only if this is a brand-new DB;
    // on an existing DB this is a no-op and metal_type is
    // added separately below).
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS products (
            id SERIAL PRIMARY KEY,
            name TEXT NOT NULL,
            category TEXT,
            description TEXT,
            metal_type VARCHAR(10) NOT NULL DEFAULT 'gold',
            purity VARCHAR(10),
            weight_grams NUMERIC(10,3) DEFAULT 0,
            making_charges NUMERIC(10,2) DEFAULT 0,
            stone_price NUMERIC(10,2) DEFAULT 0,
            image_filename TEXT,
            in_stock INTEGER NOT NULL DEFAULT 1,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Existing installs: add the new column if it's missing.
    await pool.query(`
        ALTER TABLE products
        ADD COLUMN IF NOT EXISTS metal_type VARCHAR(10) NOT NULL DEFAULT 'gold';
    `);

    // ------------------------------------------------------
    // MAKING CHARGES — fixed legacy charges + per-gram rates
    // ------------------------------------------------------

    // Add new columns without changing existing product pricing.
    await pool.query(`
        ALTER TABLE products
        ADD COLUMN IF NOT EXISTS making_charge_mode VARCHAR(20),
        ADD COLUMN IF NOT EXISTS making_charge_per_gram NUMERIC(10,2),
        ADD COLUMN IF NOT EXISTS uses_default_making_charge BOOLEAN;
    `);

    // Preserve every existing product's current fixed making charge.
    await pool.query(`
        UPDATE products
        SET
            making_charge_mode = 'fixed',
            making_charge_per_gram = 500,
            uses_default_making_charge = FALSE
        WHERE
            making_charge_mode IS NULL
            OR making_charge_per_gram IS NULL
            OR uses_default_making_charge IS NULL;
    `);

    // Defaults for newly created products.
    await pool.query(`
        ALTER TABLE products
        ALTER COLUMN making_charge_mode SET DEFAULT 'per_gram',
        ALTER COLUMN making_charge_per_gram SET DEFAULT 500,
        ALTER COLUMN uses_default_making_charge SET DEFAULT TRUE;

        ALTER TABLE products
        ALTER COLUMN making_charge_mode SET NOT NULL,
        ALTER COLUMN making_charge_per_gram SET NOT NULL,
        ALTER COLUMN uses_default_making_charge SET NOT NULL;
    `);

    // Store-wide making charge settings.
    await pool.query(`
        CREATE TABLE IF NOT EXISTS store_settings (
            setting_key VARCHAR(100) PRIMARY KEY,
            setting_value NUMERIC(10,2) NOT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Default rate: ₹500 per gram for both gold and silver.
    await pool.query(`
        INSERT INTO store_settings (setting_key, setting_value)
        VALUES ('default_making_charge_per_gram', 500)
        ON CONFLICT (setting_key) DO NOTHING;
    `);


    // ------------------------------------------------------
    // CATALOGUE & INVENTORY METADATA
    // ------------------------------------------------------
    await pool.query(`
        ALTER TABLE products
        ADD COLUMN IF NOT EXISTS sku VARCHAR(60),
        ADD COLUMN IF NOT EXISTS craftsmanship_type VARCHAR(20),
        ADD COLUMN IF NOT EXISTS availability_type VARCHAR(20),
        ADD COLUMN IF NOT EXISTS stock_quantity INTEGER,
        ADD COLUMN IF NOT EXISTS is_sample BOOLEAN,
        ADD COLUMN IF NOT EXISTS is_active BOOLEAN;
    `);

    // Preserve legacy visibility while introducing real quantities.
    await pool.query(`
        UPDATE products
        SET
            craftsmanship_type = COALESCE(craftsmanship_type, 'machine_made'),
            availability_type = COALESCE(availability_type, 'ready_stock'),
            stock_quantity = COALESCE(stock_quantity, CASE WHEN in_stock > 0 THEN 1 ELSE 0 END),
            is_sample = COALESCE(is_sample, FALSE),
            is_active = COALESCE(is_active, TRUE);
    `);

    await pool.query(`
        ALTER TABLE products
            ALTER COLUMN craftsmanship_type SET DEFAULT 'machine_made',
            ALTER COLUMN craftsmanship_type SET NOT NULL,
            ALTER COLUMN availability_type SET DEFAULT 'ready_stock',
            ALTER COLUMN availability_type SET NOT NULL,
            ALTER COLUMN stock_quantity SET DEFAULT 0,
            ALTER COLUMN stock_quantity SET NOT NULL,
            ALTER COLUMN is_sample SET DEFAULT FALSE,
            ALTER COLUMN is_sample SET NOT NULL,
            ALTER COLUMN is_active SET DEFAULT TRUE,
            ALTER COLUMN is_active SET NOT NULL;
    `);

    await pool.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_products_sku_unique
        ON products (sku)
        WHERE sku IS NOT NULL AND sku <> '';
    `);

    // ------------------------------------------------------
    // GOLD RATES (already used by server.js; created here too
    // so a fresh Supabase database works out of the box)
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS gold_rates (
            id SERIAL PRIMARY KEY,
            purity VARCHAR(10) NOT NULL,
            rate_per_gram NUMERIC(10,2) NOT NULL,
            source TEXT,
            fetched_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // ------------------------------------------------------
    // SILVER RATES — owner-entered manually, no external API.
    // One row per purity, upserted whenever the owner updates it.
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS silver_rates (
            id SERIAL PRIMARY KEY,
            purity VARCHAR(10) NOT NULL UNIQUE,
            rate_per_gram NUMERIC(10,2) NOT NULL DEFAULT 0,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await pool.query(`
        INSERT INTO silver_rates (purity, rate_per_gram)
        VALUES ('999', 0), ('925', 0)
        ON CONFLICT (purity) DO NOTHING;
    `);

    // ------------------------------------------------------
    // PRODUCT IMAGES — gallery, one row per photo, stored on
    // Cloudinary. product.image_filename (legacy, local file)
    // is kept working as a fallback for old products.
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS product_images (
            id SERIAL PRIMARY KEY,
            product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
            image_url TEXT NOT NULL,
            cloudinary_public_id TEXT,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await pool.query(`
        ALTER TABLE product_images
        ADD COLUMN IF NOT EXISTS storage_path TEXT;
    `);

    // ------------------------------------------------------
    // CUSTOMER ENQUIRIES — contact form submissions.
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_enquiries (
            id SERIAL PRIMARY KEY,
            customer_name VARCHAR(150) NOT NULL,
            phone VARCHAR(30) NOT NULL,
            message TEXT NOT NULL,
            product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'new',
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT customer_enquiries_status_check
                CHECK (status IN ('new', 'contacted', 'follow-up', 'completed'))
        );
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_customer_enquiries_status_created
        ON customer_enquiries (status, created_at DESC);
    `);

    await pool.query(`
        ALTER TABLE customer_enquiries
        ADD COLUMN IF NOT EXISTS customer_id UUID,
        ADD COLUMN IF NOT EXISTS customer_email TEXT;
    `);
    // ------------------------------------------------------
    // CUSTOMER ENQUIRY ATTACHMENTS
    // ------------------------------------------------------
    await pool.query(`
    CREATE TABLE IF NOT EXISTS enquiry_attachments (
        id SERIAL PRIMARY KEY,
        enquiry_id INTEGER NOT NULL
            REFERENCES customer_enquiries(id) ON DELETE CASCADE,
        file_name VARCHAR(255) NOT NULL,
        file_type VARCHAR(100) NOT NULL,
        file_size BIGINT NOT NULL,
        file_url TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
`);

    await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_enquiry_attachments_enquiry_id
    ON enquiry_attachments (enquiry_id);
`);

    // ------------------------------------------------------
    // CUSTOMER ORDER REQUESTS (payment integration is separate)
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_orders (
            id SERIAL PRIMARY KEY,
            customer_id UUID NOT NULL,
            customer_email TEXT,
            customer_name VARCHAR(150) NOT NULL,
            customer_phone VARCHAR(30) NOT NULL,
            status VARCHAR(24) NOT NULL DEFAULT 'requested',
            payment_status VARCHAR(24) NOT NULL DEFAULT 'unpaid',
            total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT customer_orders_status_check
                CHECK (status IN ('requested', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'))
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_order_items (
            id SERIAL PRIMARY KEY,
            order_id INTEGER NOT NULL REFERENCES customer_orders(id) ON DELETE CASCADE,
            product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
            product_name TEXT NOT NULL,
            quantity INTEGER NOT NULL CHECK (quantity > 0),
            unit_price NUMERIC(12,2) NOT NULL,
            line_total NUMERIC(12,2) NOT NULL
        );
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_customer_orders_customer_created
        ON customer_orders (customer_id, created_at DESC);
    `);

    // Cashfree hosted-checkout references and payment audit fields.
    await pool.query(`
        ALTER TABLE customer_orders
            ADD COLUMN IF NOT EXISTS cashfree_order_id TEXT UNIQUE,
            ADD COLUMN IF NOT EXISTS cashfree_payment_session_id TEXT,
            ADD COLUMN IF NOT EXISTS cashfree_payment_id TEXT,
            ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP;
    `);
    // ------------------------------------------------------
    // ORDER STATUS WORKFLOW — align admin and customer tracking
    // ------------------------------------------------------
    // Preserve historical orders while translating the old workflow.
    await pool.query(`
        ALTER TABLE customer_orders
            DROP CONSTRAINT IF EXISTS customer_orders_status_check;

        UPDATE customer_orders SET status = 'shipped' WHERE status = 'ready';
        UPDATE customer_orders SET status = 'delivered' WHERE status = 'completed';

        ALTER TABLE customer_orders
            ADD CONSTRAINT customer_orders_status_check
            CHECK (status IN ('requested', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'));
    `);

    // ------------------------------------------------------
    // ADMIN USERS — secure admin account storage
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS admin_users (
            id SERIAL PRIMARY KEY,
            username VARCHAR(100) NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            session_version INTEGER NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Import the existing admin account on first migration.
    // Existing database credentials are never overwritten.
    if (process.env.ADMIN_USERNAME && process.env.ADMIN_PASSWORD_HASH) {
        await pool.query(
            `INSERT INTO admin_users (username, password_hash)
             VALUES ($1, $2)
             ON CONFLICT (username) DO NOTHING`,
            [process.env.ADMIN_USERNAME, process.env.ADMIN_PASSWORD_HASH]
        );
    }

    // ------------------------------------------------------
    // COUPON MANAGEMENT
    // ------------------------------------------------------
    await pool.query(`
        CREATE TABLE IF NOT EXISTS coupons (
            id SERIAL PRIMARY KEY,
            code VARCHAR(50) NOT NULL UNIQUE,
            description TEXT,
            discount_type VARCHAR(20) NOT NULL
                CHECK (discount_type IN ('percentage', 'fixed')),
            discount_value NUMERIC(12,2) NOT NULL
                CHECK (discount_value > 0),
            max_discount NUMERIC(12,2),
            min_order_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
            usage_limit INTEGER,
            usage_count INTEGER NOT NULL DEFAULT 0,
            per_customer_limit INTEGER NOT NULL DEFAULT 1,
            first_order_only BOOLEAN NOT NULL DEFAULT FALSE,
            applicable_metal VARCHAR(20) NOT NULL DEFAULT 'all'
                CHECK (applicable_metal IN ('all', 'gold', 'silver')),
            allow_cod BOOLEAN NOT NULL DEFAULT TRUE,
            starts_at TIMESTAMPTZ,
            expires_at TIMESTAMPTZ,
            is_active BOOLEAN NOT NULL DEFAULT TRUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CHECK (max_discount IS NULL OR max_discount >= 0),
            CHECK (min_order_amount >= 0),
            CHECK (usage_limit IS NULL OR usage_limit >= 0),
            CHECK (usage_count >= 0),
            CHECK (per_customer_limit > 0),
            CHECK (discount_type <> 'percentage' OR discount_value <= 100)
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_coupons (
            id SERIAL PRIMARY KEY,
            customer_id UUID NOT NULL,
            coupon_id INTEGER NOT NULL
                REFERENCES coupons(id) ON DELETE CASCADE,
            assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
            assigned_by INTEGER
                REFERENCES admin_users(id) ON DELETE SET NULL,
            UNIQUE (customer_id, coupon_id)
        );
    `);

    await pool.query(`
        CREATE TABLE IF NOT EXISTS coupon_redemptions (
            id SERIAL PRIMARY KEY,
            coupon_id INTEGER NOT NULL
                REFERENCES coupons(id) ON DELETE RESTRICT,
            customer_id UUID NOT NULL,
            order_id INTEGER UNIQUE
                REFERENCES customer_orders(id) ON DELETE SET NULL,
            discount_amount NUMERIC(12,2) NOT NULL
                CHECK (discount_amount >= 0),
            redeemed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Store the applied coupon and discount on each order.
    await pool.query(`
        ALTER TABLE customer_orders
            ADD COLUMN IF NOT EXISTS coupon_id INTEGER
                REFERENCES coupons(id) ON DELETE SET NULL,
            ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50),
            ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2)
                NOT NULL DEFAULT 0;
    `);

    await pool.query(`
        ALTER TABLE coupons
            ADD COLUMN IF NOT EXISTS applicable_categories TEXT[] NOT NULL DEFAULT '{}';
    `);
    await pool.query(`
        ALTER TABLE coupon_redemptions
            ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'redeemed';
    `);
    await pool.query(`
        ALTER TABLE coupon_redemptions
            DROP CONSTRAINT IF EXISTS coupon_redemptions_status_check;
        ALTER TABLE coupon_redemptions
            ADD CONSTRAINT coupon_redemptions_status_check
            CHECK (status IN ('reserved', 'redeemed', 'released'));
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_coupons_active_expiry
        ON coupons (is_active, expires_at);
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_customer_coupons_customer
        ON customer_coupons (customer_id);
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_coupon_redemptions_customer
        ON coupon_redemptions (customer_id, coupon_id);
    `);

    console.log("  - Coupon management tables ready");

    console.log("Migration complete:");
    console.log("  - products.metal_type ready ('gold' / 'silver')");
    console.log("  - silver_rates table ready (owner sets 999K/925K manually)");
    console.log("  - product_images table ready (multi-photo gallery via Supabase Storage)");
    console.log("  - customer_enquiries table ready");

    await pool.end();
}

migrate().catch((error) => {
    console.error("Migration failed:", error);
    process.exit(1);
});
