
import { Router, Request, Response } from "express";
import pool from "../config/db";

const router = Router();

type OrderInputItem = {
  productSku: string;
  quantity: number | string;
  unitPrice?: number | string;
};

async function getOrderItems(orderId: number, db: any = pool) {
  const result = await db.query(
    `SELECT
       soi.id,
       soi."productId" AS "productId",
       p.sku AS "productSku",
       p.name AS "productName",
       soi.quantity,
       soi."unitPrice"
     FROM "SalesOrderItem" soi
     JOIN "Product" p ON p.id = soi."productId"
     WHERE soi."salesOrderId" = $1
     ORDER BY soi.id`,
    [orderId]
  );

  return result.rows;
}

async function getOrder(orderId: number, db: any = pool) {
  const result = await db.query(
    `SELECT
       so.id,
       so."orderNumber",
       so."customerName",
       so."customerEmail",
       so."warehouseId",
       so.status,
       so."orderDate",
       so.notes,
       so.total,
       w.name AS "warehouseName",
       w.city AS "warehouseCity"
     FROM "SalesOrder" so
     LEFT JOIN "Warehouse" w ON w.id = so."warehouseId"
     WHERE so.id = $1`,
    [orderId]
  );

  if (!result.rows.length) return null;

  const order = result.rows[0];
  const items = await getOrderItems(orderId, db);

  return {
    ...order,
    warehouse: {
      id: order.warehouseId,
      name: order.warehouseName,
      city: order.warehouseCity,
    },
    items,
  };
}

async function prepareItems(db: any, items: unknown) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("Add at least one product to the order.");
  }

  const prepared = [];

  for (const item of items as OrderInputItem[]) {
    const sku = String(item.productSku || "").trim();
    const quantity = Number(item.quantity);

    if (!sku || !Number.isInteger(quantity) || quantity <= 0) {
      throw new Error("Each item must have a product SKU and a valid quantity.");
    }

    const productResult = await db.query(
      `SELECT id, sku, name, price
       FROM "Product"
       WHERE sku = $1`,
      [sku]
    );

    if (!productResult.rows.length) {
      throw new Error(`Product with SKU ${sku} was not found.`);
    }

    const product = productResult.rows[0];
    const unitPrice =
      item.unitPrice === undefined || item.unitPrice === ""
        ? Number(product.price)
        : Number(item.unitPrice);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new Error(`Invalid price for ${product.name}.`);
    }

    prepared.push({
      productId: product.id,
      productSku: product.sku,
      productName: product.name,
      quantity,
      unitPrice,
    });
  }

  return prepared;
}

router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT
         so.id,
         so."orderNumber",
         so."customerName",
         so."customerEmail",
         so."warehouseId",
         so.status,
         so."orderDate",
         so.notes,
         so.total,
         w.name AS "warehouseName",
         w.city AS "warehouseCity"
       FROM "SalesOrder" so
       LEFT JOIN "Warehouse" w ON w.id = so."warehouseId"
       ORDER BY so."createdAt" DESC, so.id DESC`
    );

    const orders = await Promise.all(
      result.rows.map(async (order: any) => ({
        ...order,
        warehouse: {
          id: order.warehouseId,
          name: order.warehouseName,
          city: order.warehouseCity,
        },
        items: await getOrderItems(order.id),
      }))
    );

    res.json(orders);
  } catch (error) {
    console.error("GET sales orders error:", error);
    res.status(500).json({ message: "Could not load sales orders." });
  }
});

router.post("/", async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const {
      customerName,
      customerEmail,
      warehouseId,
      notes,
      items,
    } = req.body;

    if (!String(customerName || "").trim()) {
      return res.status(400).json({ message: "Customer name is required." });
    }

    const warehouse = Number(warehouseId);
    if (!Number.isInteger(warehouse) || warehouse <= 0) {
      return res.status(400).json({ message: "Select a valid warehouse." });
    }

    await client.query("BEGIN");

    const warehouseCheck = await client.query(
      `SELECT id FROM "Warehouse" WHERE id = $1`,
      [warehouse]
    );

    if (!warehouseCheck.rows.length) {
      throw new Error("Selected warehouse was not found.");
    }

    const preparedItems = await prepareItems(client, items);
    const total = preparedItems.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    );

    const orderNumber = `SO-${Date.now()}`;

    const inserted = await client.query(
      `INSERT INTO "SalesOrder"
         ("orderNumber", "customerName", "customerEmail",
          "warehouseId", status, "orderDate", notes, total,
          "createdAt", "updatedAt")
       VALUES ($1, $2, $3, $4, 'Pending', CURRENT_DATE, $5, $6, NOW(), NOW())
       RETURNING id`,
      [
        orderNumber,
        String(customerName).trim(),
        String(customerEmail || "").trim() || null,
        warehouse,
        String(notes || "").trim() || null,
        total,
      ]
    );

    const orderId = inserted.rows[0].id;

    for (const item of preparedItems) {
      await client.query(
        `INSERT INTO "SalesOrderItem"
           ("salesOrderId", "productId", quantity, "unitPrice")
         VALUES ($1, $2, $3, $4)`,
        [orderId, item.productId, item.quantity, item.unitPrice]
      );
    }

    await client.query("COMMIT");
    res.status(201).json(await getOrder(orderId));
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("POST sales order error:", error);
    res.status(400).json({
      message: error.message || "Could not create sales order.",
    });
  } finally {
    client.release();
  }
});

router.put("/:id", async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const orderId = Number(req.params.id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return res.status(400).json({ message: "Invalid sales order ID." });
    }

    await client.query("BEGIN");

    const locked = await client.query(
      `SELECT * FROM "SalesOrder" WHERE id = $1 FOR UPDATE`,
      [orderId]
    );

    if (!locked.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Sales order not found." });
    }

    const order = locked.rows[0];

    if (order.status !== "Pending") {
      throw new Error("Only pending sales orders can be changed.");
    }

    // Status update: complete or cancel the order.
    if (req.body.status) {
      const nextStatus = req.body.status;

      if (!["Completed", "Cancelled"].includes(nextStatus)) {
        throw new Error("Invalid sales order status.");
      }

      if (nextStatus === "Completed") {
        const items = await getOrderItems(orderId, client);

        for (const item of items) {
          const stockUpdate = await client.query(
            `UPDATE "StockItem"
             SET quantity = quantity - $1, "updatedAt" = NOW()
             WHERE "productId" = $2
               AND "warehouseId" = $3
               AND quantity >= $1
             RETURNING quantity`,
            [item.quantity, item.productId, order.warehouseId]
          );

          if (!stockUpdate.rows.length) {
            throw new Error(
              `Not enough stock for ${item.productName} (${item.productSku}) in the selected warehouse.`
            );
          }

          await client.query(
            `INSERT INTO "StockMovement"
               ("productId", "warehouseId", type, quantity, date)
             VALUES ($1, $2, 'OUT', $3, NOW())`,
            [item.productId, order.warehouseId, item.quantity]
          );

          await client.query(
            `UPDATE "Product"
             SET stock = (
               SELECT COALESCE(SUM(quantity), 0)
               FROM "StockItem"
               WHERE "productId" = $1
             ),
             "updatedAt" = NOW()
             WHERE id = $1`,
            [item.productId]
          );
        }
      }

      await client.query(
        `UPDATE "SalesOrder"
         SET status = $1, "updatedAt" = NOW()
         WHERE id = $2`,
        [nextStatus, orderId]
      );
    } else {
      // Edit a pending order. This does not change stock.
      const {
        customerName,
        customerEmail,
        warehouseId,
        notes,
        items,
      } = req.body;

      if (!String(customerName || "").trim()) {
        throw new Error("Customer name is required.");
      }

      const warehouse = Number(warehouseId);
      if (!Number.isInteger(warehouse) || warehouse <= 0) {
        throw new Error("Select a valid warehouse.");
      }

      const warehouseCheck = await client.query(
        `SELECT id FROM "Warehouse" WHERE id = $1`,
        [warehouse]
      );

      if (!warehouseCheck.rows.length) {
        throw new Error("Selected warehouse was not found.");
      }

      const preparedItems = await prepareItems(client, items);
      const total = preparedItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0
      );

      await client.query(
        `UPDATE "SalesOrder"
         SET "customerName" = $1,
             "customerEmail" = $2,
             "warehouseId" = $3,
             notes = $4,
             total = $5,
             "updatedAt" = NOW()
         WHERE id = $6`,
        [
          String(customerName).trim(),
          String(customerEmail || "").trim() || null,
          warehouse,
          String(notes || "").trim() || null,
          total,
          orderId,
        ]
      );

      await client.query(
        `DELETE FROM "SalesOrderItem" WHERE "salesOrderId" = $1`,
        [orderId]
      );

      for (const item of preparedItems) {
        await client.query(
          `INSERT INTO "SalesOrderItem"
             ("salesOrderId", "productId", quantity, "unitPrice")
           VALUES ($1, $2, $3, $4)`,
          [orderId, item.productId, item.quantity, item.unitPrice]
        );
      }
    }

    await client.query("COMMIT");
    res.json(await getOrder(orderId));
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("PUT sales order error:", error);
    res.status(400).json({
      message: error.message || "Could not update sales order.",
    });
  } finally {
    client.release();
  }
});

router.delete("/:id", async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const orderId = Number(req.params.id);

    await client.query("BEGIN");

    const result = await client.query(
      `SELECT status FROM "SalesOrder" WHERE id = $1 FOR UPDATE`,
      [orderId]
    );

    if (!result.rows.length) {
      await client.query("ROLLBACK");
      return res.status(404).json({ message: "Sales order not found." });
    }

    if (result.rows[0].status !== "Pending") {
      throw new Error("Only pending sales orders can be deleted.");
    }

    await client.query(
      `DELETE FROM "SalesOrderItem" WHERE "salesOrderId" = $1`,
      [orderId]
    );

    await client.query(`DELETE FROM "SalesOrder" WHERE id = $1`, [orderId]);

    await client.query("COMMIT");
    res.json({ message: "Sales order deleted successfully." });
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("DELETE sales order error:", error);
    res.status(400).json({
      message: error.message || "Could not delete sales order.",
    });
  } finally {
    client.release();
  }
});

export default router;
