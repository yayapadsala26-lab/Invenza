
import { Router, type Request, type Response } from "express";
import pool from "../config/db";
import type { PoolClient } from "pg";

const router = Router();

type Database = typeof pool | PoolClient;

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

class ApiError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function getOptionalText(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text || null;
}

async function rollback(db: PoolClient, active: boolean) {
  if (!active) return;

  try {
    await db.query("ROLLBACK");
  } catch (error) {
    console.error("Sales order rollback error:", error);
  }
}

// GET ONE SALES ORDER
async function getOrder(id: number, db: Database = pool) {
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

  if (header.rows.length === 0) return null;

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
    items: items.rows.map((item) => ({
      ...item,
      productId: Number(item.productId),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
    })),
  };
}

// VALIDATE AND PREPARE PRODUCTS
async function prepareItems(
  db: PoolClient,
  items: unknown
): Promise<PreparedItem[]> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ApiError("Add at least one product to the order.");
  }

  const prepared: PreparedItem[] = [];

  for (const raw of items as OrderItemInput[]) {
    const sku = String(raw.productSku || "").trim();
    const quantity = Number(raw.quantity);

    if (!sku || !Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new ApiError(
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

    if (product.rows.length === 0) {
      throw new ApiError(`Product ${sku} was not found.`);
    }

    const unitPrice =
      raw.unitPrice === undefined || raw.unitPrice === null
        ? Number(product.rows[0].unit_price)
        : Number(raw.unitPrice);

    if (
      !Number.isFinite(unitPrice) ||
      unitPrice <= 0 ||
      !Number.isFinite(Number(unitPrice.toFixed(2)))
    ) {
      throw new ApiError(`Invalid selling price for ${sku}.`);
    }

    prepared.push({
      productId: Number(product.rows[0].product_id),
      productSku: sku,
      quantity,
      unitPrice: Number(unitPrice.toFixed(2)),
    });
  }

  return prepared;
}

// VALIDATE STOCK IN THE SELECTED WAREHOUSE
async function validateWarehouseStock(
  db: PoolClient,
  warehouseId: number,
  items: PreparedItem[]
) {
  const requestedByProduct = new Map<number, number>();

  for (const item of items) {
    requestedByProduct.set(
      item.productId,
      (requestedByProduct.get(item.productId) || 0) + item.quantity
    );
  }

  for (const [productId, requested] of requestedByProduct) {
    const result = await db.query(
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

    if (result.rows.length === 0) {
      throw new ApiError(`Product ${productId} was not found.`);
    }

    const available = Number(result.rows[0].quantity);
    const productName = result.rows[0].name;

    if (requested > available) {
      throw new ApiError(
        `${productName}: ${requested} requested, but only ${available} available in the selected warehouse.`
      );
    }
  }
}

// SAVE ORDER ITEMS AND CALCULATE TOTAL IN POSTGRESQL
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
  }

  const totalResult = await db.query(
    `
    SELECT COALESCE(
      SUM(quantity * unit_price),
      0
    ) AS total
    FROM sales_order_items
    WHERE sales_order_id = $1
    `,
    [orderId]
  );

  const total = Number(totalResult.rows[0].total);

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

// DEDUCT STOCK WHEN A SALES ORDER IS COMPLETED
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

  if (items.rows.length === 0) {
    throw new ApiError("This sales order has no products.");
  }

  for (const item of items.rows) {
    const requested = Number(item.quantity);

    // Lock stock before checking and deducting.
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
      throw new ApiError(
        `${item.product_name}: ${requested} requested, but only ${available} available.`
      );
    }

    // Atomic deduction with an additional safety condition.
    const update = await db.query(
      `
      UPDATE stock
      SET
        quantity = quantity - $1,
        updated_at = NOW()
      WHERE product_id = $2
        AND warehouse_id = $3
        AND quantity >= $1
      RETURNING quantity
      `,
      [requested, item.product_id, warehouseId]
    );

    if (update.rows.length === 0) {
      throw new ApiError(
        `Stock deduction failed for ${item.product_name}. Please try again.`
      );
    }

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
      result.rows.map((row) =>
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
  let transactionActive = false;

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

    if (!name || !Number.isInteger(warehouse) || warehouse <= 0) {
      throw new ApiError(
        "Customer name and a valid warehouse are required."
      );
    }

    await db.query("BEGIN");
    transactionActive = true;

    const warehouseResult = await db.query(
      `
      SELECT warehouse_id
      FROM warehouses
      WHERE warehouse_id = $1
      `,
      [warehouse]
    );

    if (warehouseResult.rows.length === 0) {
      throw new ApiError("Selected warehouse does not exist.");
    }

    const prepared = await prepareItems(db, items);

    await validateWarehouseStock(db, warehouse, prepared);

    // Find or create the customer.
    const customerResult = await db.query(
      `
      INSERT INTO customers (name, email)
      VALUES ($1, $2)
      ON CONFLICT (email)
      DO UPDATE SET name = EXCLUDED.name
      RETURNING customer_id
      `,
      [name, email]
    );

    const customerId = Number(customerResult.rows[0].customer_id);

    const orderResult = await db.query(
      `
      INSERT INTO sales_orders (
        customer_id,
        warehouse_id,
        status,
        order_date,
        notes
      )
      VALUES ($1, $2, 'Pending', NOW(), $3)
      RETURNING sales_order_id
      `,
      [customerId, warehouse, getOptionalText(notes)]
    );

    const id = Number(orderResult.rows[0].sales_order_id);

    await saveItems(db, id, prepared);

    await db.query("COMMIT");
    transactionActive = false;

    res.status(201).json(await getOrder(id));
  } catch (error) {
    await rollback(db, transactionActive);

    console.error("Create sales order error:", error);

    const status = error instanceof ApiError ? error.statusCode : 500;

    res.status(status).json({
      message: getErrorMessage(error),
    });
  } finally {
    db.release();
  }
});

// UPDATE SALES ORDER
router.put("/:id", async (req: Request, res: Response) => {
  const db = await pool.connect();
  let transactionActive = false;

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new ApiError("Invalid sales order ID.");
    }

    await db.query("BEGIN");
    transactionActive = true;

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

    if (existing.rows.length === 0) {
      throw new ApiError("Sales order not found.", 404);
    }

    const old = existing.rows[0];

    // UPDATE ORDER STATUS
    if (req.body.status !== undefined) {
      const status = req.body.status;

      if (!VALID_STATUSES.includes(status)) {
        throw new ApiError("Invalid sales order status.");
      }

      if (old.status !== "Pending") {
        throw new ApiError(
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
      transactionActive = false;

      res.json(await getOrder(id));
      return;
    }

    // ONLY PENDING ORDERS CAN BE EDITED.
    if (old.status !== "Pending") {
      throw new ApiError(
        "Only pending sales orders can be edited."
      );
    }

    const name = String(req.body.customerName || "").trim();

    const email =
      String(req.body.customerEmail || "").trim().toLowerCase() ||
      null;

    const warehouse = Number(req.body.warehouseId);

    if (!name || !Number.isInteger(warehouse) || warehouse <= 0) {
      throw new ApiError(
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

    if (warehouseResult.rows.length === 0) {
      throw new ApiError("Selected warehouse does not exist.");
    }

    const prepared = await prepareItems(db, req.body.items);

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
      SET
        warehouse_id = $1,
        notes = $2
      WHERE sales_order_id = $3
      `,
      [warehouse, getOptionalText(req.body.notes), id]
    );

    await saveItems(db, id, prepared);

    await db.query("COMMIT");
    transactionActive = false;

    res.json(await getOrder(id));
  } catch (error) {
    await rollback(db, transactionActive);

    console.error("Update sales order error:", error);

    const status = error instanceof ApiError ? error.statusCode : 500;

    res.status(status).json({
      message: getErrorMessage(error),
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
      throw new ApiError("Invalid sales order ID.");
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

    if (result.rows.length === 0) {
      return res.status(409).json({
        message: "Only pending sales orders can be deleted.",
      });
    }

    res.json({
      message: "Sales order deleted successfully.",
    });
  } catch (error) {
    console.error("Delete sales order error:", error);

    const status = error instanceof ApiError ? error.statusCode : 500;

    res.status(status).json({
      message: getErrorMessage(error),
    });
  }
});

export default router;
