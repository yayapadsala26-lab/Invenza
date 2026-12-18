
import { Router, type Request, type Response } from "express";
import pool from "../config/db";
import type { Pool, PoolClient } from "pg";

const router = Router();

const validStatuses = ["Pending", "Approved", "Received", "Cancelled"];

const toDatabaseStatus = (status: string) =>
  status === "Ordered" ? "Approved" : status;

const toFrontendStatus = (status: string) =>
  status === "Approved" ? "Ordered" : status;

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected database error occurred.";
}

async function getOrder(
  id: number,
  db: Pool | PoolClient = pool
) {
  const result = await db.query(
    `
    SELECT
      po.purchase_order_id AS id,
      'PO-' || po.purchase_order_id AS "orderNumber",
      po.supplier_id AS "supplierId",
      s.name AS "supplierName",
      po.warehouse_id AS "warehouseId",
      w.name AS "warehouseName",
      po.order_date AS "orderDate",
      po.expected_date AS "expectedDate",
      po.status,
      po.notes,
      po.total_amount AS total,
      poi.purchase_item_id AS "itemId",
      p.product_id AS "productId",
      p.sku AS "productSku",
      p.name AS "productName",
      poi.quantity,
      poi.unit_cost AS "unitPrice"
    FROM purchase_orders po
    JOIN suppliers s
      ON s.supplier_id = po.supplier_id
    LEFT JOIN warehouses w
      ON w.warehouse_id = po.warehouse_id
    LEFT JOIN purchase_order_items poi
      ON poi.purchase_order_id = po.purchase_order_id
    LEFT JOIN products p
      ON p.product_id = poi.product_id
    WHERE po.purchase_order_id = $1
    ORDER BY poi.purchase_item_id
    `,
    [id]
  );

  if (!result.rowCount) return null;

  const row = result.rows[0];

  return {
    id: Number(row.id),
    orderNumber: row.orderNumber,
    supplierId: Number(row.supplierId),
    supplierName: row.supplierName,
    warehouseId:
      row.warehouseId === null ? null : Number(row.warehouseId),
    warehouseName: row.warehouseName || "",
    orderDate: row.orderDate,
    expectedDate: row.expectedDate,
    status: toFrontendStatus(row.status),
    notes: row.notes || "",
    total: Number(row.total || 0),
    productId:
      row.productId === null ? null : Number(row.productId),
    productSku: row.productSku || "",
    productName: row.productName || "",
    quantity: Number(row.quantity || 0),
    unitPrice: Number(row.unitPrice || 0),
  };
}

async function receivePurchaseOrder(
  db: PoolClient,
  orderId: number,
  warehouseId: number
) {
  const items = await db.query(
    `
    SELECT product_id, quantity
    FROM purchase_order_items
    WHERE purchase_order_id = $1
    `,
    [orderId]
  );

  if (!items.rowCount) {
    throw new Error("This purchase order has no products.");
  }

  for (const item of items.rows) {
    const quantity = Number(item.quantity);

    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Purchase order contains an invalid quantity.");
    }

    await db.query(
      `
      INSERT INTO stock (
        product_id,
        warehouse_id,
        quantity,
        updated_at
      )
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (product_id, warehouse_id)
      DO UPDATE SET
        quantity = stock.quantity + EXCLUDED.quantity,
        updated_at = NOW()
      `,
      [item.product_id, warehouseId, quantity]
    );

    await db.query(
      `
      INSERT INTO stock_movements (
        product_id,
        warehouse_id,
        movement_type,
        quantity_change,
        reference,
        notes
      )
      VALUES ($1, $2, 'IN', $3, $4, $5)
      `,
      [
        item.product_id,
        warehouseId,
        quantity,
        `PO-${orderId}`,
        "Purchase order received",
      ]
    );
  }
}

// GET ALL PURCHASE ORDERS
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `
      SELECT purchase_order_id
      FROM purchase_orders
      ORDER BY order_date DESC
      `
    );

    const orders = await Promise.all(
      result.rows.map((row) =>
        getOrder(Number(row.purchase_order_id))
      )
    );

    res.json(orders.filter(Boolean));
  } catch (error: unknown) {
    console.error("Get purchase orders error:", error);

    res.status(500).json({
      message: "Failed to fetch purchase orders.",
    });
  }
});

// CREATE PURCHASE ORDER
router.post("/", async (req: Request, res: Response) => {
  const db = await pool.connect();
  let transactionStarted = false;

  try {
    const {
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      orderDate,
      expectedDate,
      status = "Pending",
      notes = "",
    } = req.body;

    const supplier = Number(supplierId);
    const warehouse = Number(warehouseId);
    const qty = Number(quantity);
    const price = Number(unitPrice);
    const dbStatus = toDatabaseStatus(status);

    if (
      !Number.isInteger(supplier) || supplier <= 0 ||
      !Number.isInteger(warehouse) || warehouse <= 0 ||
      !String(productSku || "").trim() ||
      !Number.isInteger(qty) || qty <= 0 ||
      !Number.isFinite(price) || price <= 0 ||
      !validStatuses.includes(dbStatus) ||
      !orderDate ||
      !expectedDate ||
      String(expectedDate).slice(0, 10) <
        String(orderDate).slice(0, 10)
    ) {
      return res.status(400).json({
        message:
          "Please provide valid supplier, warehouse, product, quantity, price and dates.",
      });
    }

    await db.query("BEGIN");
    transactionStarted = true;

    const supplierResult = await db.query(
      `SELECT supplier_id FROM suppliers WHERE supplier_id = $1`,
      [supplier]
    );

    if (!supplierResult.rowCount) {
      throw new Error("Supplier not found.");
    }

    const warehouseResult = await db.query(
      `SELECT warehouse_id FROM warehouses WHERE warehouse_id = $1`,
      [warehouse]
    );

    if (!warehouseResult.rowCount) {
      throw new Error("Warehouse not found.");
    }

    const productResult = await db.query(
      `SELECT product_id FROM products WHERE sku = $1`,
      [String(productSku).trim()]
    );

    if (!productResult.rowCount) {
      throw new Error("Product not found.");
    }

    const total = qty * price;

    const orderResult = await db.query(
      `
      INSERT INTO purchase_orders (
        supplier_id,
        warehouse_id,
        order_date,
        expected_date,
        status,
        notes,
        total_amount
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING purchase_order_id
      `,
      [
        supplier,
        warehouse,
        orderDate,
        expectedDate,
        dbStatus,
        String(notes).trim(),
        total,
      ]
    );

    const id = Number(orderResult.rows[0].purchase_order_id);

    await db.query(
      `
      INSERT INTO purchase_order_items (
        purchase_order_id,
        product_id,
        quantity,
        unit_cost
      )
      VALUES ($1, $2, $3, $4)
      `,
      [id, productResult.rows[0].product_id, qty, price]
    );

    if (dbStatus === "Received") {
      await receivePurchaseOrder(db, id, warehouse);
    }

    await db.query("COMMIT");
    transactionStarted = false;

    res.status(201).json(await getOrder(id));
  } catch (error: unknown) {
    if (transactionStarted) {
      await db.query("ROLLBACK");
    }

    console.error("Create purchase order error:", error);

    res.status(400).json({
      message: getErrorMessage(error),
    });
  } finally {
    db.release();
  }
});

// UPDATE PURCHASE ORDER
router.put("/:id", async (req: Request, res: Response) => {
  const db = await pool.connect();
  let transactionStarted = false;

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "Invalid purchase order ID.",
      });
    }

    const {
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      orderDate,
      expectedDate,
      status,
      notes = "",
    } = req.body;

    const supplier = Number(supplierId);
    const warehouse = Number(warehouseId);
    const qty = Number(quantity);
    const price = Number(unitPrice);
    const dbStatus = toDatabaseStatus(status);

    if (
      !Number.isInteger(supplier) || supplier <= 0 ||
      !Number.isInteger(warehouse) || warehouse <= 0 ||
      !String(productSku || "").trim() ||
      !Number.isInteger(qty) || qty <= 0 ||
      !Number.isFinite(price) || price <= 0 ||
      !validStatuses.includes(dbStatus) ||
      !orderDate ||
      !expectedDate ||
      String(expectedDate).slice(0, 10) <
        String(orderDate).slice(0, 10)
    ) {
      return res.status(400).json({
        message: "Please provide valid purchase order details.",
      });
    }

    await db.query("BEGIN");
    transactionStarted = true;

    const existing = await db.query(
      `
      SELECT status
      FROM purchase_orders
      WHERE purchase_order_id = $1
      FOR UPDATE
      `,
      [id]
    );

    if (!existing.rowCount) {
      throw new Error("Purchase order not found.");
    }

    if (existing.rows[0].status === "Received") {
      throw new Error("A received purchase order cannot be edited.");
    }

    const supplierResult = await db.query(
      `SELECT supplier_id FROM suppliers WHERE supplier_id = $1`,
      [supplier]
    );

    if (!supplierResult.rowCount) {
      throw new Error("Supplier not found.");
    }

    const warehouseResult = await db.query(
      `SELECT warehouse_id FROM warehouses WHERE warehouse_id = $1`,
      [warehouse]
    );

    if (!warehouseResult.rowCount) {
      throw new Error("Warehouse not found.");
    }

    const productResult = await db.query(
      `SELECT product_id FROM products WHERE sku = $1`,
      [String(productSku).trim()]
    );

    if (!productResult.rowCount) {
      throw new Error("Product not found.");
    }

    const total = qty * price;

    await db.query(
      `
      UPDATE purchase_orders
      SET
        supplier_id = $1,
        warehouse_id = $2,
        order_date = $3,
        expected_date = $4,
        status = $5,
        notes = $6,
        total_amount = $7
      WHERE purchase_order_id = $8
      `,
      [
        supplier,
        warehouse,
        orderDate,
        expectedDate,
        dbStatus,
        String(notes).trim(),
        total,
        id,
      ]
    );

    const itemResult = await db.query(
      `
      SELECT purchase_item_id
      FROM purchase_order_items
      WHERE purchase_order_id = $1
      ORDER BY purchase_item_id
      LIMIT 1
      `,
      [id]
    );

    if (itemResult.rowCount) {
      await db.query(
        `
        UPDATE purchase_order_items
        SET product_id = $1, quantity = $2, unit_cost = $3
        WHERE purchase_item_id = $4
        `,
        [
          productResult.rows[0].product_id,
          qty,
          price,
          itemResult.rows[0].purchase_item_id,
        ]
      );
    } else {
      await db.query(
        `
        INSERT INTO purchase_order_items (
          purchase_order_id,
          product_id,
          quantity,
          unit_cost
        )
        VALUES ($1, $2, $3, $4)
        `,
        [id, productResult.rows[0].product_id, qty, price]
      );
    }

    if (dbStatus === "Received") {
      await receivePurchaseOrder(db, id, warehouse);
    }

    await db.query("COMMIT");
    transactionStarted = false;

    res.json(await getOrder(id));
  } catch (error: unknown) {
    if (transactionStarted) {
      await db.query("ROLLBACK");
    }

    console.error("Update purchase order error:", error);

    res.status(400).json({
      message: getErrorMessage(error),
    });
  } finally {
    db.release();
  }
});

// DELETE PURCHASE ORDER
router.delete("/:id", async (req: Request, res: Response) => {
  const db = await pool.connect();
  let transactionStarted = false;

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "Invalid purchase order ID.",
      });
    }

    await db.query("BEGIN");
    transactionStarted = true;

    const order = await db.query(
      `
      SELECT status
      FROM purchase_orders
      WHERE purchase_order_id = $1
      FOR UPDATE
      `,
      [id]
    );

    if (!order.rowCount) {
      throw new Error("Purchase order not found.");
    }

    if (order.rows[0].status === "Received") {
      throw new Error("Received purchase orders cannot be deleted.");
    }

    await db.query(
      `DELETE FROM purchase_order_items WHERE purchase_order_id = $1`,
      [id]
    );

    await db.query(
      `DELETE FROM purchase_orders WHERE purchase_order_id = $1`,
      [id]
    );

    await db.query("COMMIT");
    transactionStarted = false;

    res.json({
      message: "Purchase order deleted successfully.",
    });
  } catch (error: unknown) {
    if (transactionStarted) {
      await db.query("ROLLBACK");
    }

    console.error("Delete purchase order error:", error);

    res.status(400).json({
      message: getErrorMessage(error),
    });
  } finally {
    db.release();
  }
});

export default router;
