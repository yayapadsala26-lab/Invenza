
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import pool from "./config/db";
pool.query("SELECT current_database()")
  .then((result) => {
    console.log("Connected database:", result.rows[0].current_database);
  })
  .catch((error) => {
    console.error("Database connection failed:", error.message);
  });

import suppliersRouter from "./routes/suppliers";
import productsRouter from "./routes/products";
import purchaseOrdersRouter from "./routes/purchase-orders";
import warehousesRouter from "./routes/warehouses";
import stockRouter from "./routes/stock";
import salesOrdersRouter from "./routes/sales-orders";
import reportsRoutes from "./routes/reports";
import dashboardRouter from "./routes/dashboard";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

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

app.use("/api/suppliers", suppliersRouter);
app.use("/api/products", productsRouter);
app.use("/api/purchase-orders", purchaseOrdersRouter);
app.use("/api/warehouses", warehousesRouter);
app.use("/api/stock", stockRouter);
app.use("/api/sales-orders", salesOrdersRouter);
app.use("/api/reports", reportsRoutes);
app.use("/api/dashboard", dashboardRouter);

app.listen(PORT, () => {
  console.log(`Invenza server running on port ${PORT}`);
});