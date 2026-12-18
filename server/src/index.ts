
import express from "express";
import cors from "cors";

import pool from "./config/db";

import suppliersRouter from "./routes/suppliers";
import productsRouter from "./routes/products";
import purchaseOrdersRouter from "./routes/purchase-orders";
import warehousesRouter from "./routes/warehouses";
import stockRouter from "./routes/stock";
import salesOrdersRouter from "./routes/sales-orders";
import reportsRoutes from "./routes/reports";
import dashboardRouter from "./routes/dashboard";
import categoriesRouter from "./routes/categories";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => {
  res.send("Welcome to Invenza API!");
});

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");

    res.json({
      success: true,
      message: "Invenza backend and PostgreSQL are connected!",
    });
  } catch (error) {
    console.error("Database connection error:", error);

    res.status(500).json({
      success: false,
      message: "Database connection failed.",
    });
  }
});

app.get("/api/categories-debug", (_req, res) => {
  res.json({
    success: true,
    message: "Categories route registration is working.",
  });
});

// API routes
app.use("/api/categories", categoriesRouter);
app.use("/api/suppliers", suppliersRouter);
app.use("/api/products", productsRouter);
app.use("/api/purchase-orders", purchaseOrdersRouter);
app.use("/api/warehouses", warehousesRouter);
app.use("/api/stock", stockRouter);
app.use("/api/sales-orders", salesOrdersRouter);
app.use("/api/reports", reportsRoutes);
app.use("/api/dashboard", dashboardRouter);

// Verify database before starting the server.
async function startServer() {
  try {
    const result = await pool.query("SELECT current_database()");

    console.log(
      "Connected database:",
      result.rows[0].current_database
    );

    app.listen(PORT, () => {
      console.log(`Invenza server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to PostgreSQL:", error);
    process.exitCode = 1;
  }
}

startServer();
