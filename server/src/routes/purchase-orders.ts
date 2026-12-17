import { Router, Request, Response } from "express";
import pool from "../config/db";
import {
  Queryable,
  addStock,
  recordMovement,
  syncProductStock,
} from "../lib/stock";

const router = Router();

const validStatuses = ["Pending", "Ordered", "Received", "Cancelled"];

// One row per purchase order, joined with its supplier, warehouse and first item.
const ORDER_SELECT = `
  SELECT
    po.id,
    po."orderNumber",
    po."supplierId",
    s.name AS "supplierName",
    po."warehouseId",
    w.name AS "warehouseName",
    po.status::text AS status,
    po."orderDate",
    po."expectedDate",
    po.notes,
    po.total,
    it."productId",
    p.sku AS "productSku",
    p.name AS "productName",
    it.quantity,
    it."unitPrice"
  FROM "PurchaseOrder" po
  INNER JOIN "Supplier" s ON s.id = po."supplierId"
  INNER JOIN "Warehouse" w ON w.id = po."warehouseId"
  LEFT JOIN LATERAL (
    SELECT "productId", quantity, "unitPrice"
    FROM "PurchaseOrderItem"
    WHERE "purchaseOrderId" = po.id
    ORDER BY id
    LIMIT 1
  ) it ON true
  LEFT JOIN "Product" p ON p.id = it."productId"
`;

function toDateOnly(value: Date) {
  return value.toISOString().slice(0, 10);
}

function formatOrder(row: any) {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    supplierId: row.supplierId,
    supplier: row.supplierName,
    supplierName: row.supplierName,
    warehouseId: row.warehouseId,
    warehouseName: row.warehouseName,
    status: row.status,
    orderDate: toDateOnly(row.orderDate),
    expectedDate: row.expectedDate ? toDateOnly(row.expectedDate) : "",
    notes: row.notes ?? "",
    total: Number(row.total),
    productId: row.productId ?? null,
    productSku: row.productSku ?? "",
    productName: row.productName ?? "",
    quantity: row.quantity ?? 0,
    unitPrice: row.unitPrice != null ? Number(row.unitPrice) : 0,
  };
}

async function getOrder(db: Queryable, id: number) {
  const result = await db.query(`${ORDER_SELECT} WHERE po.id = $1`, [id]);

  return result.rows[0] ? formatOrder(result.rows[0]) : null;
}

// Returns an ISO string, null for an empty value, or undefined for an invalid date.
function parseDate(value: unknown): string | null | undefined {
  if (value === null || value === "") return null;

  const date = new Date(String(value));

  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

// Add received stock and record its movement in the same transaction.
async function receiveStock(
  db: Queryable,
  productId: number,
  warehouseId: number,
  quantity: number
) {
  await addStock(db, productId, warehouseId, quantity);
  await recordMovement(db, productId, warehouseId, "IN", quantity);
  await syncProductStock(db, productId);
}

function sendDatabaseError(
  res: Response,
  error: any,
  label: string,
  fallbackMessage: string
) {
  console.error(label, error);

  // 23505 = unique violation, 23503 = foreign key violation
  if (error?.code === "23505") {
    res.status(409).json({ message: "A purchase order with this order number already exists." });
    return;
  }

  if (error?.code === "23503") {
    res.status(409).json({ message: "A linked supplier, warehouse or product no longer exists." });
    return;
  }

  res.status(500).json({ message: fallbackMessage });
}

// GET all purchase orders
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `${ORDER_SELECT} ORDER BY po."createdAt" DESC, po.id DESC`
    );

    res.json(result.rows.map(formatOrder));
  } catch (error) {
    console.error("Get purchase orders error:", error);
    res.status(500).json({ message: "Failed to fetch purchase orders." });
  }
});

// POST create purchase order
router.post("/", async (req: Request, res: Response) => {
  let client;

  try {
    const {
      orderNumber,
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      status,
      orderDate,
      expectedDate,
      notes,
    } = req.body;

    const qty = Number(quantity);
    const price = Number(unitPrice);
    const selectedStatus = status || "Pending";

    if (
      !Number.isInteger(Number(supplierId)) ||
      Number(supplierId) <= 0 ||
      !Number.isInteger(Number(warehouseId)) ||
      Number(warehouseId) <= 0 ||
      !productSku ||
      !Number.isInteger(qty) ||
      qty <= 0 ||
      !Number.isFinite(price) ||
      price < 0 ||
      !validStatuses.includes(selectedStatus)
    ) {
      res.status(400).json({ message: "Please provide valid order details." });
      return;
    }

    const orderDateIso = parseDate(orderDate ?? null);
    const expectedDateIso = parseDate(expectedDate ?? null);

    if (orderDateIso === undefined || expectedDateIso === undefined) {
      res.status(400).json({ message: "Please provide valid order dates." });
      return;
    }

    const [product, supplier, warehouse] = await Promise.all([
      pool.query(`SELECT id FROM "Product" WHERE sku = $1`, [String(productSku)]),
      pool.query(`SELECT id FROM "Supplier" WHERE id = $1`, [Number(supplierId)]),
      pool.query(`SELECT id FROM "Warehouse" WHERE id = $1`, [Number(warehouseId)]),
    ]);

    if (product.rows.length === 0) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    if (supplier.rows.length === 0) {
      res.status(404).json({ message: "Supplier not found." });
      return;
    }

    if (warehouse.rows.length === 0) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const productId: number = product.rows[0].id;

    client = await pool.connect();
    await client.query("BEGIN");

    const created = await client.query(
      `
        INSERT INTO "PurchaseOrder"
          ("orderNumber", "supplierId", "warehouseId", status, "orderDate",
           "expectedDate", notes, total, "createdAt", "updatedAt")
        VALUES
          ($1, $2, $3, $4::"PurchaseOrderStatus",
           COALESCE($5::timestamp, CURRENT_TIMESTAMP::timestamp),
           $6::timestamp, $7, $8, NOW(), NOW())
        RETURNING id
      `,
      [
        typeof orderNumber === "string" && orderNumber.trim()
          ? orderNumber.trim()
          : null,
        Number(supplierId),
        Number(warehouseId),
        selectedStatus,
        orderDateIso,
        expectedDateIso,
        notes || null,
        qty * price,
      ]
    );

    const orderId: number = created.rows[0].id;

    await client.query(
      `
        INSERT INTO "PurchaseOrderItem"
          ("purchaseOrderId", "productId", quantity, "unitPrice")
        VALUES ($1, $2, $3, $4)
      `,
      [orderId, productId, qty, price]
    );

    // If the order is created as Received, record its stock immediately.
    if (selectedStatus === "Received") {
      await receiveStock(client, productId, Number(warehouseId), qty);
    }

    await client.query("COMMIT");

    res.status(201).json(await getOrder(pool, orderId));
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);

    sendDatabaseError(
      res,
      error,
      "Create purchase order error:",
      "Failed to create purchase order."
    );
  } finally {
    client?.release();
  }
});

// PUT update purchase order
router.put("/:id", async (req: Request, res: Response) => {
  let client;

  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid purchase order ID." });
      return;
    }

    const existing = await getOrder(pool, id);

    if (!existing) {
      res.status(404).json({ message: "Purchase order not found." });
      return;
    }

    const {
      orderNumber,
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      status,
      orderDate,
      expectedDate,
      notes,
    } = req.body;

    if (status !== undefined && !validStatuses.includes(status)) {
      res.status(400).json({ message: "Invalid purchase order status." });
      return;
    }

    // A received order has already changed stock. Its stock details cannot
    // be changed or received again.
    if (existing.status === "Received") {
      const stockDetailsChanged =
        (status !== undefined && status !== "Received") ||
        (warehouseId !== undefined &&
          Number(warehouseId) !== existing.warehouseId) ||
        (quantity !== undefined && Number(quantity) !== existing.quantity) ||
        (productSku !== undefined &&
          String(productSku) !== existing.productSku) ||
        (unitPrice !== undefined && Number(unitPrice) !== existing.unitPrice);

      if (stockDetailsChanged) {
        res.status(400).json({
          message:
            "This order has already been received. Its product, quantity, warehouse and status cannot be changed.",
        });
        return;
      }
    }

    const orderDateIso =
      orderDate !== undefined ? parseDate(orderDate) : null;
    const expectedDateIso =
      expectedDate !== undefined ? parseDate(expectedDate) : null;

    if (orderDateIso === undefined || expectedDateIso === undefined) {
      res.status(400).json({ message: "Please provide valid order dates." });
      return;
    }

    if (supplierId !== undefined) {
      const supplier = await pool.query(
        `SELECT id FROM "Supplier" WHERE id = $1`,
        [Number(supplierId)]
      );

      if (supplier.rows.length === 0) {
        res.status(404).json({ message: "Supplier not found." });
        return;
      }
    }

    if (warehouseId !== undefined) {
      const warehouse = await pool.query(
        `SELECT id FROM "Warehouse" WHERE id = $1`,
        [Number(warehouseId)]
      );

      if (warehouse.rows.length === 0) {
        res.status(404).json({ message: "Warehouse not found." });
        return;
      }
    }

    let productIdToReceive: number | null = existing.productId;
    let quantityToReceive: number = existing.quantity;
    let newItem: { productId: number; quantity: number; unitPrice: number } | null = null;
    let newTotal: number | null = null;

    if (
      productSku !== undefined ||
      quantity !== undefined ||
      unitPrice !== undefined
    ) {
      let productRow: { id: number } | undefined;

      if (productSku) {
        const found = await pool.query(
          `SELECT id FROM "Product" WHERE sku = $1`,
          [String(productSku)]
        );
        productRow = found.rows[0];
      } else if (existing.productId) {
        const found = await pool.query(
          `SELECT id FROM "Product" WHERE id = $1`,
          [existing.productId]
        );
        productRow = found.rows[0];
      }

      if (!productRow) {
        res.status(404).json({ message: "Product not found." });
        return;
      }

      const qty = Number(quantity ?? existing.quantity);
      const price = Number(unitPrice ?? existing.unitPrice);

      if (
        !Number.isInteger(qty) ||
        qty <= 0 ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        res.status(400).json({ message: "Invalid quantity or unit price." });
        return;
      }

      productIdToReceive = productRow.id;
      quantityToReceive = qty;
      newTotal = qty * price;

      const itemChanged =
        productRow.id !== existing.productId ||
        qty !== existing.quantity ||
        price !== existing.unitPrice;

      if (itemChanged) {
        newItem = { productId: productRow.id, quantity: qty, unitPrice: price };
      }
    }

    const willBeReceived =
      existing.status !== "Received" &&
      (status ?? existing.status) === "Received";

    if (willBeReceived && (!productIdToReceive || !quantityToReceive)) {
      res.status(400).json({
        message: "This order has no valid product to receive.",
      });
      return;
    }

    // Build the UPDATE from only the fields that were sent.
    const sets: string[] = [];
    const values: unknown[] = [];
    const setColumn = (column: string, value: unknown, cast = "") => {
      values.push(value);
      sets.push(`"${column}" = $${values.length}${cast}`);
    };

    if (orderNumber !== undefined) {
      setColumn(
        "orderNumber",
        typeof orderNumber === "string" && orderNumber.trim()
          ? orderNumber.trim()
          : null
      );
    }

    if (supplierId !== undefined) setColumn("supplierId", Number(supplierId));
    if (warehouseId !== undefined) setColumn("warehouseId", Number(warehouseId));
    if (status !== undefined) setColumn("status", status, `::"PurchaseOrderStatus"`);

    // The order date cannot be empty, so an empty value leaves it unchanged.
    if (orderDate !== undefined && orderDateIso !== null) {
      setColumn("orderDate", orderDateIso, "::timestamp");
    }

    if (expectedDate !== undefined) {
      setColumn("expectedDate", expectedDateIso, "::timestamp");
    }

    if (notes !== undefined) setColumn("notes", notes || null);
    if (newTotal !== null) setColumn("total", newTotal);

    sets.push(`"updatedAt" = NOW()`);
    values.push(id);

    client = await pool.connect();
    await client.query("BEGIN");

    // Lock the order and make sure nobody changed its status since we read it.
    // This stops the same order from being received twice.
    const locked = await client.query(
      `SELECT status::text AS status FROM "PurchaseOrder" WHERE id = $1 FOR UPDATE`,
      [id]
    );

    if (locked.rows.length === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ message: "Purchase order not found." });
      return;
    }

    if (locked.rows[0].status !== existing.status) {
      await client.query("ROLLBACK");
      res.status(409).json({
        message: "This purchase order was changed by someone else. Please reload and try again.",
      });
      return;
    }

    const saved = await client.query(
      `
        UPDATE "PurchaseOrder"
        SET ${sets.join(", ")}
        WHERE id = $${values.length}
        RETURNING "warehouseId"
      `,
      values
    );

    if (newItem) {
      await client.query(
        `DELETE FROM "PurchaseOrderItem" WHERE "purchaseOrderId" = $1`,
        [id]
      );

      await client.query(
        `
          INSERT INTO "PurchaseOrderItem"
            ("purchaseOrderId", "productId", quantity, "unitPrice")
          VALUES ($1, $2, $3, $4)
        `,
        [id, newItem.productId, newItem.quantity, newItem.unitPrice]
      );
    }

    // Only a transition from a non-received status to Received adds stock.
    if (willBeReceived) {
      await receiveStock(
        client,
        productIdToReceive!,
        saved.rows[0].warehouseId,
        quantityToReceive
      );
    }

    await client.query("COMMIT");

    res.json(await getOrder(pool, id));
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);

    sendDatabaseError(
      res,
      error,
      "Update purchase order error:",
      "Failed to update purchase order."
    );
  } finally {
    client?.release();
  }
});

// DELETE purchase order
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid purchase order ID." });
      return;
    }

    const order = await pool.query(
      `SELECT status::text AS status FROM "PurchaseOrder" WHERE id = $1`,
      [id]
    );

    if (order.rows.length === 0) {
      res.status(404).json({ message: "Purchase order not found." });
      return;
    }

    if (order.rows[0].status === "Received") {
      res.status(400).json({
        message:
          "Received purchase orders cannot be deleted because their stock has already been recorded.",
      });
      return;
    }

    // Its items are removed automatically (ON DELETE CASCADE).
    await pool.query(`DELETE FROM "PurchaseOrder" WHERE id = $1`, [id]);

    res.json({ message: "Purchase order deleted successfully." });
  } catch (error) {
    console.error("Delete purchase order error:", error);
    res.status(500).json({ message: "Failed to delete purchase order." });
  }
});

export default router;