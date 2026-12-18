
import { Router, type Request, type Response } from "express";
import pool from "../config/db";
import type { PoolClient } from "pg";

const router = Router();

type OrderItemInput = {
  productSku: string;
  quantity: number | string;
  unitPrice?: number | string;
};

type PreparedItem = {
  productId: number;
  productSku: string;
  quantity: number;
  unitPrice: number;
};

const VALID_STATUSES = ["Pending", "Completed", "Cancelled"];

async function getOrder(id: number, db: any = pool) {
  const header = await db.query(
    `
    SELECT
      so.sales_order_id AS id,
      'SO-' || so.sales_order_id AS "orderNumber",
      c.name AS "customerName",
      c.email AS "customerEmail",
      so.warehouse_id AS "warehouseId",
      w.name AS "warehouseName",
      w.city AS "warehouseCity",
      so.status,
      so.order_date AS "orderDate",
      so.total_amount AS total,
      so.notes
    FROM sales_orders so
    JOIN customers c
      ON c.customer_id = so.customer_id
    JOIN warehouses w
      ON w.warehouse_id = so.warehouse_id
    WHERE so.sales_order_id = $1
    `,
    [id]
  );

  if (!header.rowCount) return null;

  const items = await db.query(
    `
    SELECT
      soi.sales_item_id AS id,
      p.product_id AS "productId",
      p.sku AS "productSku",
      p.name AS "productName",
      soi.quantity,
      soi.unit_price AS "unitPrice"
    FROM sales_order_items soi
    JOIN products p
      ON p.product_id = soi.product_id
    WHERE soi.sales_order_id = $1
    ORDER BY soi.sales_item_id
    `,
    [id]
  );

  const order = header.rows[0];

  return {
    ...order,
    total: Number(order.total),
    warehouseId: Number(order.warehouseId),
    warehouse: {
      id: Number(order.warehouseId),
      name: order.warehouseName,
      city: order.warehouseCity,
    },
    items: items.rows.map((item: any) => ({
      ...item,
      productId: Number(item.productId),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
    })),
  };
}

// Prepare and validate order products.
async function prepareItems(
  db: PoolClient,
  items: unknown
): Promise<PreparedItem[]> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one product to the order.");
  }

  const prepared: PreparedItem[] = [];

  for (const raw of items as OrderItemInput[]) {
    const sku = String(raw.productSku || "").trim();
    const quantity = Number(raw.quantity);

    if (!sku || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error(
        "Every product needs a valid SKU and positive quantity."
      );
    }

    const product = await db.query(
      `
      SELECT product_id, unit_price
      FROM products
      WHERE sku = $1
      `,
      [sku]
    );

    if (!product.rowCount) {
      throw new Error(`Product ${sku} was not found.`);
    }

    const unitPrice =
      raw.unitPrice === undefined
        ? Number(product.rows[0].unit_price)
        : Number(raw.unitPrice);

    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error(`Invalid selling price for ${sku}.`);
    }

    prepared.push({
      productId: Number(product.rows[0].product_id),
      productSku: sku,
      quantity,
      unitPrice,
    });
  }

  return prepared;
}

// Check available stock in the selected warehouse.
async function validateWarehouseStock(
  db: PoolClient,
  warehouseId: number,
  items: PreparedItem[]
) {
  const requestedByProduct = new Map<number, number>();

  for (const item of items) {
    requestedByProduct.set(
      item.productId,
      (requestedByProduct.get(item.productId) || 0) +
        item.quantity
    );
  }

  for (const [productId, requested] of requestedByProduct) {
    const stock = await db.query(
      `
      SELECT
        COALESCE(s.quantity, 0) AS quantity,
        p.name
      FROM products p
      LEFT JOIN stock s
        ON s.product_id = p.product_id
        AND s.warehouse_id = $2
      WHERE p.product_id = $1
      `,
      [productId, warehouseId]
    );

    const available = Number(stock.rows[0]?.quantity || 0);
    const productName = stock.rows[0]?.name || `Product ${productId}`;

    if (requested > available) {
      throw new Error(
        `${productName}: ${requested} requested, but only ${available} available in the selected warehouse.`
      );
    }
  }
}

// Save products and calculate order total.
async function saveItems(
  db: PoolClient,
  orderId: number,
  items: PreparedItem[]
) {
  await db.query(
    `
    DELETE FROM sales_order_items
    WHERE sales_order_id = $1
    `,
    [orderId]
  );

  let total = 0;

  for (const item of items) {
    await db.query(
      `
      INSERT INTO sales_order_items
        (sales_order_id, product_id, quantity, unit_price)
      VALUES ($1, $2, $3, $4)
      `,
      [
        orderId,
        item.productId,
        item.quantity,
        item.unitPrice,
      ]
    );

    total += item.quantity * item.unitPrice;
  }

  await db.query(
    `
    UPDATE sales_orders
    SET total_amount = $1
    WHERE sales_order_id = $2
    `,
    [total, orderId]
  );

  return total;
}

// Deduct warehouse stock when completing an order.
async function completeOrder(
  db: PoolClient,
  orderId: number,
  warehouseId: number
) {
  const items = await db.query(
    `
    SELECT
      soi.product_id,
      p.name AS product_name,
      SUM(soi.quantity)::integer AS quantity
    FROM sales_order_items soi
    JOIN products p
      ON p.product_id = soi.product_id
    WHERE soi.sales_order_id = $1
    GROUP BY soi.product_id, p.name
    ORDER BY soi.product_id
    `,
    [orderId]
  );

  if (!items.rowCount) {
    throw new Error("This sales order has no products.");
  }

  for (const item of items.rows) {
    const requested = Number(item.quantity);

    // Lock the stock record to prevent concurrent deductions.
    const stock = await db.query(
      `
      SELECT quantity
      FROM stock
      WHERE product_id = $1
        AND warehouse_id = $2
      FOR UPDATE
      `,
      [item.product_id, warehouseId]
    );

    const available = Number(stock.rows[0]?.quantity ?? 0);

    if (available < requested) {
      throw new Error(
        `${item.product_name}: ${requested} requested, but only ${available} available.`
      );
    }

    await db.query(
      `
      UPDATE stock
      SET
        quantity = quantity - $1,
        updated_at = NOW()
      WHERE product_id = $2
        AND warehouse_id = $3
      `,
      [requested, item.product_id, warehouseId]
    );

    await db.query(
      `
      INSERT INTO stock_movements
        (
          product_id,
          warehouse_id,
          movement_type,
          quantity_change,
          reference,
          notes
        )
      VALUES ($1, $2, 'OUT', $3, $4, $5)
      `,
      [
        item.product_id,
        warehouseId,
        -requested,
        `SO-${orderId}`,
        "Sales order completed",
      ]
    );
  }
}

// GET ALL SALES ORDERS
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `
      SELECT sales_order_id
      FROM sales_orders
      ORDER BY order_date DESC, sales_order_id DESC
      `
    );

    const orders = await Promise.all(
      result.rows.map((row: any) =>
        getOrder(Number(row.sales_order_id))
      )
    );

    res.json(orders.filter(Boolean));
  } catch (error) {
    console.error("Get sales orders error:", error);

    res.status(500).json({
      message: "Could not load sales orders.",
    });
  }
});

// CREATE SALES ORDER
router.post("/", async (req: Request, res: Response) => {
  const db = await pool.connect();

  try {
    const {
      customerName,
      customerEmail,
      warehouseId,
      notes,
      items,
    } = req.body;

    const name = String(customerName || "").trim();
    const email =
      String(customerEmail || "").trim().toLowerCase() || null;
    const warehouse = Number(warehouseId);

    if (
      !name ||
      !Number.isInteger(warehouse) ||
      warehouse <= 0
    ) {
      return res.status(400).json({
        message: "Customer name and a valid warehouse are required.",
      });
    }

    await db.query("BEGIN");

    const warehouseResult = await db.query(
      `
      SELECT warehouse_id
      FROM warehouses
      WHERE warehouse_id = $1
      `,
      [warehouse]
    );

    if (!warehouseResult.rowCount) {
      throw new Error("Selected warehouse does not exist.");
    }

    const prepared = await prepareItems(db, items);

    // Validate stock before creating the order.
    await validateWarehouseStock(db, warehouse, prepared);

    // Create or update customer.
    const customerResult = await db.query(
      `
      INSERT INTO customers(name, email)
      VALUES($1, $2)
      ON CONFLICT(email)
      DO UPDATE SET name = EXCLUDED.name
      RETURNING customer_id
      `,
      [name, email]
    );

    // Create sales order.
    const orderResult = await db.query(
      `
      INSERT INTO sales_orders
        (customer_id, warehouse_id, status, order_date, notes)
      VALUES($1, $2, 'Pending', NOW(), $3)
      RETURNING sales_order_id
      `,
      [customerResult.rows[0].customer_id, warehouse, notes || null]
    );

    const id = Number(orderResult.rows[0].sales_order_id);

    await saveItems(db, id, prepared);

    await db.query("COMMIT");

    res.status(201).json(await getOrder(id));
  } catch (error: any) {
    await db.query("ROLLBACK");

    console.error("Create sales order error:", error);

    res.status(400).json({
      message: error.message || "Could not create sales order.",
    });
  } finally {
    db.release();
  }
});

// UPDATE SALES ORDER
router.put("/:id", async (req: Request, res: Response) => {
  const db = await pool.connect();

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "Invalid sales order ID.",
      });
    }

    await db.query("BEGIN");

    const existing = await db.query(
      `
      SELECT
        status,
        customer_id,
        warehouse_id
      FROM sales_orders
      WHERE sales_order_id = $1
      FOR UPDATE
      `,
      [id]
    );

    if (!existing.rowCount) {
      throw new Error("Sales order not found.");
    }

    const old = existing.rows[0];

    // STATUS UPDATE
    if (req.body.status !== undefined) {
      const status = req.body.status;

      if (!VALID_STATUSES.includes(status)) {
        throw new Error("Invalid sales order status.");
      }

      if (old.status !== "Pending") {
        throw new Error(
          "Only pending orders can change status."
        );
      }

      if (status === "Completed") {
        await completeOrder(
          db,
          id,
          Number(old.warehouse_id)
        );
      }

      await db.query(
        `
        UPDATE sales_orders
        SET status = $1
        WHERE sales_order_id = $2
        `,
        [status, id]
      );

      await db.query("COMMIT");

      return res.json(await getOrder(id));
    }

    // EDITING IS ONLY ALLOWED FOR PENDING ORDERS.
    if (old.status !== "Pending") {
      throw new Error(
        "Only pending sales orders can be edited."
      );
    }

    const name = String(req.body.customerName || "").trim();

    const email =
      String(req.body.customerEmail || "").trim().toLowerCase() ||
      null;

    const warehouse = Number(req.body.warehouseId);

    if (
      !name ||
      !Number.isInteger(warehouse) ||
      warehouse <= 0
    ) {
      throw new Error(
        "Customer name and warehouse are required."
      );
    }

    const warehouseResult = await db.query(
      `
      SELECT warehouse_id
      FROM warehouses
      WHERE warehouse_id = $1
      `,
      [warehouse]
    );

    if (!warehouseResult.rowCount) {
      throw new Error("Selected warehouse does not exist.");
    }

    const prepared = await prepareItems(db, req.body.items);

    // Validate availability in the newly selected warehouse.
    await validateWarehouseStock(db, warehouse, prepared);

    await db.query(
      `
      UPDATE customers
      SET name = $1, email = $2
      WHERE customer_id = $3
      `,
      [name, email, old.customer_id]
    );

    await db.query(
      `
      UPDATE sales_orders
      SET warehouse_id = $1,
          notes = $2
      WHERE sales_order_id = $3
      `,
      [warehouse, req.body.notes || null, id]
    );

    await saveItems(db, id, prepared);

    await db.query("COMMIT");

    res.json(await getOrder(id));
  } catch (error: any) {
    await db.query("ROLLBACK");

    console.error("Update sales order error:", error);

    res.status(400).json({
      message: error.message || "Could not update sales order.",
    });
  } finally {
    db.release();
  }
});

// DELETE SALES ORDER
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        message: "Invalid sales order ID.",
      });
    }

    const result = await pool.query(
      `
      DELETE FROM sales_orders
      WHERE sales_order_id = $1
        AND status = 'Pending'
      RETURNING sales_order_id
      `,
      [id]
    );

    if (!result.rowCount) {
      return res.status(409).json({
        message: "Only pending sales orders can be deleted.",
      });
    }

    res.json({
      message: "Sales order deleted successfully.",
    });
  } catch (error) {
    console.error("Delete sales order error:", error);

    res.status(500).json({
      message: "Could not delete sales order.",
    });
  }
});

export default router;
