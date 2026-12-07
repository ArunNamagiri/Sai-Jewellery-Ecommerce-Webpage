
const jwt = require("jsonwebtoken");

// ============================================================
// ADMIN AUTH MIDDLEWARE
// Checks JWT and database session version.
// ============================================================

function requireAdminAuth(pool) {
    return async function adminAuth(req, res, next) {
        const authHeader = req.headers.authorization || "";
        const [scheme, token] = authHeader.split(" ");

        if (scheme !== "Bearer" || !token) {
            return res.status(401).json({
                success: false,
                message: "Missing or malformed admin token",
            });
        }

        let payload;

        try {
            payload = jwt.verify(token, process.env.JWT_SECRET);

            if (
                payload.role !== "admin" ||
                !payload.username ||
                !Number.isInteger(payload.sessionVersion)
            ) {
                throw new Error("Invalid admin token");
            }
        } catch (error) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired admin session, please log in again",
            });
        }

        try {
            const result = await pool.query(
                `SELECT session_version
                 FROM admin_users
                 WHERE username = $1`,
                [payload.username]
            );

            if (
                result.rows.length === 0 ||
                result.rows[0].session_version !== payload.sessionVersion
            ) {
                return res.status(401).json({
                    success: false,
                    message: "Admin session expired. Please log in again.",
                });
            }

            req.admin = { username: payload.username };
            next();
        } catch (error) {
            console.error("Admin session validation failed");
            return res.status(500).json({
                success: false,
                message: "Unable to validate admin session",
            });
        }
    };
}

module.exports = {
    requireAdminAuth,
};
