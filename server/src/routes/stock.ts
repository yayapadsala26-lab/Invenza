
import { Router } from "express";
import type { PoolClient } from "pg";
import pool from "../config/db";
import { changeStock, type MovementType } from "../lib/stock";

const router = Router();

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected database error occurred.";
}

async function rollbackSafely(client: PoolClient) {
  try {
    await client.query("ROLLBACK");
  } catch (error) {
    console.error("Transaction rollback error:", error);
  }
}

// GET all current stock records
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.product_id AS id,
        p.sku AS "productSku",
        p.name AS "productName",
        COALESCE(cat.name, 'Uncategorized') AS category,
        w.warehouse_id AS "warehouseId",
        w.name AS "warehouseName",
        s.quantity,
        p.unit_price AS price,
        p.reorder_level AS "reorderLevel"
      FROM stock s
      INNER JOIN products p
        ON p.product_id = s.product_id
      INNER JOIN warehouses w
        ON w.warehouse_id = s.warehouse_id
      LEFT JOIN categories cat
        ON cat.category_id = p.category_id
      ORDER BY p.name, w.name
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Fetch stock error:", error);

    res.status(500).json({
      message: "Failed to fetch stock records.",
    });
  }
});

// GET stock movement history
router.get("/movements", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        sm.movement_id AS id,
        p.sku AS "productSku",
        p.name AS "productName",
        w.warehouse_id AS "warehouseId",
        w.name AS "warehouseName",
        sm.movement_type AS type,
        sm.quantity_change AS quantity,
        sm.reference,
        sm.notes,
        sm.created_at AS date
      FROM stock_movements sm
      INNER JOIN products p
        ON p.product_id = sm.product_id
      INNER JOIN warehouses w
        ON w.warehouse_id = sm.warehouse_id
      ORDER BY sm.created_at DESC
      LIMIT 500
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Fetch stock movements error:", error);

    res.status(500).json({
      message: "Failed to fetch movement history.",
    });
  }
});

// RECORD stock movement
router.post("/movements", async (req, res) => {
  const { productSku, warehouseId, type, quantity } = req.body;

  const q = Number(quantity);
  const wid = Number(warehouseId);
  const sku = String(productSku ?? "").trim();

  if (
    !["IN", "OUT", "ADJUST"].includes(type) ||
    !Number.isInteger(q) ||
    q < 0 ||
    (type !== "ADJUST" && q === 0) ||
    !Number.isInteger(wid) ||
    wid <= 0 ||
    !sku
  ) {
    res.status(400).json({
      message: "Invalid product, warehouse, movement type or quantity.",
    });
    return;
  }

  let client: PoolClient | undefined;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const productResult = await client.query(
      `SELECT product_id
       FROM products
       WHERE sku = $1`,
      [sku]
    );

    if (productResult.rowCount === 0) {
      throw new Error("Product not found.");
    }

    const productId = Number(productResult.rows[0].product_id);

    const warehouseResult = await client.query(
      `SELECT warehouse_id
       FROM warehouses
       WHERE warehouse_id = $1`,
      [wid]
    );

    if (warehouseResult.rowCount === 0) {
      throw new Error("Warehouse not found.");
    }

    let delta: number;

    if (type === "IN") {
      delta = q;
    } else if (type === "OUT") {
      delta = -q;
    } else {
      const currentResult = await client.query(
        `SELECT quantity
         FROM stock
         WHERE product_id = $1
           AND warehouse_id = $2`,
        [productId, wid]
      );

      const currentQuantity = Number(
        currentResult.rows[0]?.quantity ?? 0
      );

      delta = q - currentQuantity;
    }

    // An unchanged physical count does not create a movement.
    if (delta === 0) {
      const currentResult = await client.query(
        `SELECT quantity
         FROM stock
         WHERE product_id = $1
           AND warehouse_id = $2`,
        [productId, wid]
      );

      const total = Number(currentResult.rows[0]?.quantity ?? 0);

      await client.query("COMMIT");

      res.status(200).json({
        message: "Stock is already at the specified quantity. No movement was needed.",
        quantity: total,
      });

      return;
    }

    const movementType = type as MovementType;

    const total = await changeStock(
      client,
      productId,
      wid,
      delta,
      movementType,
      "MANUAL",
      type === "ADJUST"
        ? "Physical stock adjustment"
        : "Manual stock movement"
    );

    await client.query("COMMIT");

    res.status(201).json({
      message: "Stock movement recorded successfully.",
      quantity: total,
    });
  } catch (error) {
    if (client) {
      await rollbackSafely(client);
    }

    console.error("Record stock movement error:", error);

    res.status(400).json({
      message: getErrorMessage(error),
    });
  } finally {
    client?.release();
  }
});

// ADD stock directly
router.post("/", async (req, res) => {
  const { productSku, warehouseId, quantity } = req.body;

  const q = Number(quantity);
  const wid = Number(warehouseId);
  const sku = String(productSku ?? "").trim();

  if (
    !sku ||
    !Number.isInteger(q) ||
    q <= 0 ||
    !Number.isInteger(wid) ||
    wid <= 0
  ) {
    res.status(400).json({
      message: "A valid product, warehouse and positive quantity are required.",
    });
    return;
  }

  let client: PoolClient | undefined;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const productResult = await client.query(
      `SELECT product_id
       FROM products
       WHERE sku = $1`,
      [sku]
    );

    if (productResult.rowCount === 0) {
      throw new Error("Product not found.");
    }

    const productId = Number(productResult.rows[0].product_id);

    const total = await changeStock(
      client,
      productId,
      wid,
      q,
      "IN",
      "MANUAL_IN",
      "Stock added"
    );

    await client.query("COMMIT");

    res.status(201).json({
      message: "Stock added successfully.",
      quantity: total,
    });
  } catch (error) {
    if (client) {
      await rollbackSafely(client);
    }

    console.error("Add stock error:", error);

    res.status(400).json({
      message: getErrorMessage(error),
    });
  } finally {
    client?.release();
  }
});

// Stock changes must be recorded as movements
router.put("/:id", (_req, res) => {
  res.status(405).json({
    message: "Stock is changed through stock movements.",
  });
});

router.delete("/:id", (_req, res) => {
  res.status(405).json({
    message: "Stock history cannot be deleted.",
  });
});

export default router;
