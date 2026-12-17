import { Router, Request, Response } from "express";
import pool from "../config/db";
import {
  addStock,
  recordMovement,
  syncProductStock,
  MovementType,
} from "../lib/stock";

const router = Router();

// An error whose message is safe to show to the user (reported as HTTP 400).
class StockError extends Error {}

async function findProduct(sku: string) {
  const result = await pool.query(
    `SELECT id, sku, name FROM "Product" WHERE sku = $1`,
    [sku]
  );

  return result.rows[0] as { id: number; sku: string; name: string } | undefined;
}

async function findWarehouse(id: number) {
  const result = await pool.query(
    `SELECT id, name FROM "Warehouse" WHERE id = $1`,
    [id]
  );

  return result.rows[0] as { id: number; name: string } | undefined;
}

// Get current stock records
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        si.id,
        p.sku AS "productSku",
        p.name AS "productName",
        si."warehouseId",
        w.name AS "warehouseName",
        si.quantity
      FROM "StockItem" si
      INNER JOIN "Product" p ON p.id = si."productId"
      INNER JOIN "Warehouse" w ON w.id = si."warehouseId"
      ORDER BY si."createdAt" DESC, si.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Get stock error:", error);
    res.status(500).json({ message: "Failed to fetch stock records." });
  }
});

// Get stock movement history
router.get("/movements", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        sm.id,
        p.sku AS "productSku",
        p.name AS "productName",
        sm."warehouseId",
        w.name AS "warehouseName",
        sm.type::text AS type,
        sm.quantity,
        sm.date
      FROM "StockMovement" sm
      INNER JOIN "Product" p ON p.id = sm."productId"
      INNER JOIN "Warehouse" w ON w.id = sm."warehouseId"
      ORDER BY sm.date DESC, sm.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Get stock movements error:", error);
    res.status(500).json({ message: "Failed to fetch movement history." });
  }
});

// Record a stock movement
router.post("/movements", async (req: Request, res: Response) => {
  let client;

  try {
    const { productSku, warehouseId, type, quantity } = req.body;

    const parsedWarehouseId = Number(warehouseId);
    const parsedQuantity = Number(quantity);

    if (!productSku || typeof productSku !== "string") {
      res.status(400).json({ message: "Please select a valid product." });
      return;
    }

    if (!Number.isInteger(parsedWarehouseId) || parsedWarehouseId <= 0) {
      res.status(400).json({ message: "Please select a valid warehouse." });
      return;
    }

    if (!["IN", "OUT", "ADJUST"].includes(type)) {
      res.status(400).json({ message: "Select a valid movement type." });
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      res.status(400).json({ message: "Quantity must be a whole number of 0 or greater." });
      return;
    }

    if (type !== "ADJUST" && parsedQuantity <= 0) {
      res.status(400).json({ message: "Stock In and Stock Out quantities must be greater than 0." });
      return;
    }

    const product = await findProduct(productSku);

    if (!product) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const warehouse = await findWarehouse(parsedWarehouseId);

    if (!warehouse) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    client = await pool.connect();
    await client.query("BEGIN");

    // Make sure the stock row exists, then lock it so two movements for the
    // same product and warehouse cannot run at the same time.
    await client.query(
      `
        INSERT INTO "StockItem"
          ("productId", "warehouseId", quantity, "createdAt", "updatedAt")
        VALUES ($1, $2, 0, NOW(), NOW())
        ON CONFLICT ("productId", "warehouseId") DO NOTHING
      `,
      [product.id, parsedWarehouseId]
    );

    const locked = await client.query(
      `
        SELECT id, quantity
        FROM "StockItem"
        WHERE "productId" = $1 AND "warehouseId" = $2
        FOR UPDATE
      `,
      [product.id, parsedWarehouseId]
    );

    const item = locked.rows[0] as { id: number; quantity: number };

    // Stock Out is stored as a positive quantity with type OUT.
    // An adjustment is stored as the signed difference.
    let movementQuantity = parsedQuantity;
    let newQuantity = item.quantity;

    if (type === "IN") {
      newQuantity = item.quantity + parsedQuantity;
    } else if (type === "OUT") {
      if (item.quantity < parsedQuantity) {
        throw new StockError("Not enough stock available in this warehouse.");
      }

      newQuantity = item.quantity - parsedQuantity;
    } else {
      movementQuantity = parsedQuantity - item.quantity;

      if (movementQuantity === 0) {
        throw new StockError(
          "The counted quantity is already the same as the current stock."
        );
      }

      newQuantity = parsedQuantity;
    }

    await client.query(
      `UPDATE "StockItem" SET quantity = $1, "updatedAt" = NOW() WHERE id = $2`,
      [newQuantity, item.id]
    );

    const movement = await recordMovement(
      client,
      product.id,
      parsedWarehouseId,
      type as MovementType,
      movementQuantity
    );

    await syncProductStock(client, product.id);
    await client.query("COMMIT");

    res.status(201).json({
      id: movement.id,
      productSku: product.sku,
      productName: product.name,
      warehouseId: parsedWarehouseId,
      warehouseName: warehouse.name,
      type,
      quantity: movementQuantity,
      date: movement.date,
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);

    console.error("Create stock movement error:", error);

    if (error instanceof StockError) {
      res.status(400).json({ message: error.message });
      return;
    }

    res.status(500).json({ message: "Failed to record stock movement." });
  } finally {
    client?.release();
  }
});

// Keep the old add-stock endpoint working for legacy migration.
// New stock entries are recorded as Stock In movements.
router.post("/", async (req: Request, res: Response) => {
  let client;

  try {
    const { productSku, warehouseId, quantity } = req.body;
    const parsedWarehouseId = Number(warehouseId);
    const parsedQuantity = Number(quantity);

    if (!productSku || typeof productSku !== "string") {
      res.status(400).json({ message: "Please select a valid product." });
      return;
    }

    if (!Number.isInteger(parsedWarehouseId) || parsedWarehouseId <= 0) {
      res.status(400).json({ message: "Please select a valid warehouse." });
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      res.status(400).json({ message: "Quantity must be a whole number of 0 or greater." });
      return;
    }

    const product = await findProduct(productSku);

    if (!product) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const warehouse = await findWarehouse(parsedWarehouseId);

    if (!warehouse) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    client = await pool.connect();
    await client.query("BEGIN");

    const item = await addStock(
      client,
      product.id,
      parsedWarehouseId,
      parsedQuantity
    );

    if (parsedQuantity > 0) {
      await recordMovement(client, product.id, parsedWarehouseId, "IN", parsedQuantity);
    }

    await syncProductStock(client, product.id);
    await client.query("COMMIT");

    res.status(201).json({
      id: item.id,
      productSku: product.sku,
      productName: product.name,
      warehouseId: parsedWarehouseId,
      warehouseName: warehouse.name,
      quantity: item.quantity,
    });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);

    console.error("Create stock error:", error);
    res.status(500).json({ message: "Failed to create stock record." });
  } finally {
    client?.release();
  }
});

// Direct editing is disabled so stock changes cannot bypass movement history.
router.put("/:id", (_req: Request, res: Response) => {
  res.status(405).json({
    message: "Direct stock editing is disabled. Record a Stock In, Stock Out, or Adjustment movement instead.",
  });
});

// Direct deletion is disabled to preserve the stock audit history.
router.delete("/:id", (_req: Request, res: Response) => {
  res.status(405).json({
    message: "Stock records cannot be deleted. Use a Stock Out or Adjustment movement instead.",
  });
});

export default router;