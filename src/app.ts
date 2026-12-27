import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes";
import invoiceRoutes from "./routes/invoiceRoutes";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import { pool } from "./config/database";

// Load environment variables
dotenv.config({
    path:
        process.env.NODE_ENV === "production"
            ? ".env.production.local"
            : ".env.development.local",
});

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be set in production");
}

// Initialize express app
export const app = express();

app.disable("x-powered-by");

// Health check for the container and the deploy script. No auth, no CORS.
app.get("/healthz", async (_req, res) => {
    let timer: NodeJS.Timeout | undefined;
    try {
        await Promise.race([
            pool.query("SELECT 1"),
            new Promise((_resolve, reject) => {
                timer = setTimeout(
                    () => reject(new Error("database check timed out")),
                    2000,
                );
            }),
        ]);
        res.json({ status: "ok" });
    } catch {
        res.status(503).json({ status: "unavailable" });
    } finally {
        clearTimeout(timer);
    }
});

// Basic middleware
app.use(express.json());
app.use(cookieParser());
app.use(
    cors({
        origin:
            process.env.NODE_ENV === "production"
                ? "https://invoice-tracker.adamrichardturner.dev"
                : "http://localhost:3000",
        credentials: true,
    }),
);

// Routes
app.use("/user", authRoutes);
app.use("/api", invoiceRoutes);

// Start server
const port = process.env.PORT || 5000;
const server = app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}/`);
});

// Stop cleanly when the container is stopped (node runs as PID 1).
function shutdown(signal: NodeJS.Signals): void {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
        pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(0), 8000).unref();
}

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);

export { server };
