
import { Router, Request, Response } from "express";
import pool from "../config/db";
import {
  recordMovement,
  syncProductStock,
} from "../lib/stock";

const router = Router();

// GET all warehouses with actual stock summaries
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        w.id,
        w.name,
        w.city,
        COALESCE(SUM(si.quantity), 0)::int AS "totalStock",
        COUNT(DISTINCT si."productId")::int AS "productCount"
      FROM "Warehouse" w
      LEFT JOIN "StockItem" si ON si."warehouseId" = w.id
      GROUP BY w.id, w.name, w.city, w."createdAt"
      ORDER BY w."createdAt" DESC, w.id DESC
    `);

    res.json(result.rows);
  } catch (error) {
    console.error("Get warehouses error:", error);
    res.status(500).json({
      message: "Failed to fetch warehouses.",
    });
  }
});

// GET one warehouse with its product-wise inventory
router.get("/:id/inventory", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid warehouse ID." });
      return;
    }

    const warehouseResult = await pool.query(
      `SELECT id, name, city FROM "Warehouse" WHERE id = $1`,
      [id]
    );

    if (warehouseResult.rows.length === 0) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const inventoryResult = await pool.query(
      `
        SELECT
          p.id,
          p.sku,
          p.name,
          COALESCE(c.name, 'Other') AS category,
          p.price,
          COALESCE(si.quantity, 0)::int AS quantity,
          p."reorderLevel",
          CASE
            WHEN COALESCE(si.quantity, 0) = 0 THEN 'Out of Stock'
            WHEN COALESCE(si.quantity, 0) <= GREATEST(p."reorderLevel", 10) THEN 'Low Stock'
            ELSE 'In Stock'
          END AS status
        FROM "StockItem" si
        INNER JOIN "Product" p ON p.id = si."productId"
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE si."warehouseId" = $1
        ORDER BY p.name ASC
      `,
      [id]
    );

    const items = inventoryResult.rows;

    const totalStock = items.reduce(
      (total, item) => total + Number(item.quantity),
      0
    );

    res.json({
      warehouse: warehouseResult.rows[0],
      items,
      totalStock,
      productCount: items.length,
    });
  } catch (error) {
    console.error("Get warehouse inventory error:", error);
    res.status(500).json({
      message: "Failed to fetch warehouse inventory.",
    });
  }
});

// ADD EXISTING PRODUCT TO WAREHOUSE
router.post("/:id/products", async (req: Request, res: Response) => {
  const warehouseId = Number(req.params.id);
  const { productSku, quantity } = req.body;
  const parsedQuantity = Number(quantity);

  if (!Number.isInteger(warehouseId) || warehouseId <= 0) {
    res.status(400).json({ message: "Invalid warehouse ID." });
    return;
  }

  if (typeof productSku !== "string" || !productSku.trim()) {
    res.status(400).json({ message: "Please select a valid product." });
    return;
  }

  if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
    res.status(400).json({
      message: "Quantity must be a whole number greater than zero.",
    });
    return;
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const warehouseResult = await client.query(
      `SELECT id, name, city FROM "Warehouse" WHERE id = $1`,
      [warehouseId]
    );

    if (warehouseResult.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const productResult = await client.query(
      `SELECT id, sku, name FROM "Product" WHERE sku = $1`,
      [productSku.trim()]
    );

    if (productResult.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const product = productResult.rows[0];

    const stockResult = await client.query(
      `
        INSERT INTO "StockItem"
          ("productId", "warehouseId", quantity, "createdAt", "updatedAt")
        VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT ("productId", "warehouseId")
        DO UPDATE SET
          quantity = "StockItem".quantity + EXCLUDED.quantity,
          "updatedAt" = CURRENT_TIMESTAMP
        RETURNING id, quantity
      `,
      [product.id, warehouseId, parsedQuantity]
    );

    const movement = await recordMovement(
      client,
      product.id,
      warehouseId,
      "IN",
      parsedQuantity
    );

    await syncProductStock(client, product.id);

    await client.query("COMMIT");

    res.status(201).json({
      message: "Product added to warehouse successfully.",
      productSku: product.sku,
      productName: product.name,
      warehouseId,
      warehouseName: warehouseResult.rows[0].name,
      quantity: Number(stockResult.rows[0].quantity),
      addedQuantity: parsedQuantity,
      movementId: movement.id,
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    console.error("Add warehouse product error:", error);

    res.status(500).json({
      message: "Failed to add product to warehouse.",
    });
  } finally {
    client?.release();
  }
});

// POST create warehouse
router.post("/", async (req: Request, res: Response) => {
  try {
    const { name, city } = req.body;

    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({
        message: "Warehouse name is required.",
      });
      return;
    }

    if (typeof city !== "string" || !city.trim()) {
      res.status(400).json({
        message: "Warehouse city is required.",
      });
      return;
    }

    const result = await pool.query(
      `
        INSERT INTO "Warehouse"
          (name, city, "createdAt", "updatedAt")
        VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id, name, city
      `,
      [name.trim(), city.trim()]
    );

    res.status(201).json({
      ...result.rows[0],
      totalStock: 0,
      productCount: 0,
    });
  } catch (error) {
    console.error("Create warehouse error:", error);
    res.status(500).json({
      message: "Failed to create warehouse.",
    });
  }
});

// PUT update warehouse
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { name, city } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid warehouse ID." });
      return;
    }

    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({
        message: "Warehouse name is required.",
      });
      return;
    }

    if (typeof city !== "string" || !city.trim()) {
      res.status(400).json({
        message: "Warehouse city is required.",
      });
      return;
    }

    const result = await pool.query(
      `
        UPDATE "Warehouse"
        SET
          name = $1,
          city = $2,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE id = $3
        RETURNING id, name, city
      `,
      [name.trim(), city.trim(), id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({
        message: "Warehouse not found.",
      });
      return;
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error("Update warehouse error:", error);
    res.status(500).json({
      message: "Failed to update warehouse.",
    });
  }
});

// DELETE warehouse only when it has no stock or order history
router.delete("/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ message: "Invalid warehouse ID." });
    return;
  }

  let client;

  try {
    client = await pool.connect();
    await client.query("BEGIN");

    const warehouse = await client.query(
      `SELECT id FROM "Warehouse" WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (warehouse.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({
        message: "Warehouse not found.",
      });
      return;
    }

    const dependencies = await client.query(
      `
        SELECT
          (SELECT COUNT(*) FROM "StockItem" WHERE "warehouseId" = $1)::int AS stock_items,
          (SELECT COUNT(*) FROM "StockMovement" WHERE "warehouseId" = $1)::int AS movements,
          (SELECT COUNT(*) FROM "PurchaseOrder" WHERE "warehouseId" = $1)::int AS purchase_orders,
          (SELECT COUNT(*) FROM "SalesOrder" WHERE "warehouseId" = $1)::int AS sales_orders
      `,
      [id]
    );

    const counts = dependencies.rows[0];

    if (
      counts.stock_items > 0 ||
      counts.movements > 0 ||
      counts.purchase_orders > 0 ||
      counts.sales_orders > 0
    ) {
      await client.query("ROLLBACK");
      res.status(400).json({
        message:
          "This warehouse cannot be deleted because it has stock records, stock movement history, or linked orders. You can edit the warehouse instead.",
      });
      return;
    }

    await client.query(
      `DELETE FROM "Warehouse" WHERE id = $1`,
      [id]
    );

    await client.query("COMMIT");

    res.json({
      message: "Warehouse deleted successfully.",
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => undefined);
    }

    console.error("Delete warehouse error:", error);

    res.status(500).json({
      message: "Failed to delete warehouse.",
    });
  } finally {
    client?.release();
  }
});

export default router;