
import { Router, Request, Response } from "express";
import pool from "../config/db";
import { changeStock } from "../lib/stock";
import { getDatabaseError, getErrorMessage } from "../lib/error";

const router = Router();

interface WarehouseBody {
  name?: unknown;
  city?: unknown;
}

interface AddProductBody {
  productSku?: unknown;
  quantity?: unknown;
}

interface WarehouseRow {
  id: number;
  name: string;
  city: string;
  totalStock?: number;
  productCount?: number;
}

interface InventoryItem {
  id: number;
  sku: string;
  name: string;
  category: string | null;
  price: number | string;
  quantity: number | string;
  reorderLevel: number | string;
  status: string;
}

interface ProductRow {
  product_id: number;
  sku: string;
  name: string;
}

interface WarehouseIdRow {
  warehouse_id: number;
}

const isPositiveInteger = (value: number): boolean =>
  Number.isInteger(value) && value > 0;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const toNumber = (value: unknown, fallback = 0): number => {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
};

// GET all warehouses
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query<WarehouseRow>(`
      SELECT
        w.warehouse_id AS id,
        w.name,
        w.city,
        COALESCE(SUM(s.quantity), 0)::int AS "totalStock",
        COUNT(s.product_id) FILTER (
          WHERE s.quantity > 0
        )::int AS "productCount"
      FROM warehouses w
      LEFT JOIN stock s
        ON s.warehouse_id = w.warehouse_id
      GROUP BY w.warehouse_id
      ORDER BY w.created_at DESC
    `);

    return res.json(result.rows);
  } catch (error: unknown) {
    console.error("Fetch warehouses error:", error);

    return res.status(500).json({
      message: "Failed to fetch warehouses.",
    });
  }
});

// GET warehouse inventory
router.get("/:id/inventory", async (req: Request, res: Response) => {
  const warehouseId = Number(req.params.id);

  if (!isPositiveInteger(warehouseId)) {
    return res.status(400).json({
      message: "Invalid warehouse ID.",
    });
  }

  try {
    const warehouseResult = await pool.query<{
      id: number;
      name: string;
      city: string;
    }>(
      `
        SELECT
          warehouse_id AS id,
          name,
          city
        FROM warehouses
        WHERE warehouse_id = $1
      `,
      [warehouseId]
    );

    if (warehouseResult.rowCount === 0) {
      return res.status(404).json({
        message: "Warehouse not found.",
      });
    }

    const inventoryResult = await pool.query<InventoryItem>(
      `
        SELECT
          p.product_id AS id,
          p.sku,
          p.name,
          c.name AS category,
          p.unit_price AS price,
          COALESCE(s.quantity, 0)::int AS quantity,
          p.reorder_level AS "reorderLevel",
          CASE
            WHEN COALESCE(s.quantity, 0) = 0
              THEN 'Out of Stock'
            WHEN s.quantity <= p.reorder_level
              THEN 'Low Stock'
            ELSE 'In Stock'
          END AS status
        FROM products p
        LEFT JOIN categories c
          ON c.category_id = p.category_id
        LEFT JOIN stock s
          ON s.product_id = p.product_id
          AND s.warehouse_id = $1
        ORDER BY p.name ASC
      `,
      [warehouseId]
    );

    const items = inventoryResult.rows.map((item) => ({
      ...item,
      price: toNumber(item.price),
      quantity: toNumber(item.quantity),
      reorderLevel: toNumber(item.reorderLevel),
    }));

    const totalStock = items.reduce(
      (total, item) => total + item.quantity,
      0
    );

    const productCount = items.filter(
      (item) => item.quantity > 0
    ).length;

    return res.json({
      warehouse: warehouseResult.rows[0],
      items,
      totalStock,
      productCount,
    });
  } catch (error: unknown) {
    console.error("Fetch warehouse inventory error:", error);

    return res.status(500).json({
      message: "Failed to fetch warehouse inventory.",
    });
  }
});

// ADD existing product stock to a warehouse
router.post(
  "/:id/products",
  async (req: Request, res: Response) => {
    const warehouseId = Number(req.params.id);
    const body = req.body as AddProductBody;
    const quantity = toNumber(body.quantity, -1);

    if (!isPositiveInteger(warehouseId)) {
      return res.status(400).json({
        message: "Invalid warehouse ID.",
      });
    }

    if (!isNonEmptyString(body.productSku)) {
      return res.status(400).json({
        message: "Product SKU is required.",
      });
    }

    if (!isPositiveInteger(quantity)) {
      return res.status(400).json({
        message: "Quantity must be a positive whole number.",
      });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const productResult = await client.query<ProductRow>(
        `
          SELECT product_id, sku, name
          FROM products
          WHERE sku = $1
        `,
        [body.productSku.trim()]
      );

      if (productResult.rowCount === 0) {
        throw new Error("Product not found.");
      }

      const warehouseResult = await client.query<{
        name: string;
      }>(
        `
          SELECT name
          FROM warehouses
          WHERE warehouse_id = $1
        `,
        [warehouseId]
      );

      if (warehouseResult.rowCount === 0) {
        throw new Error("Warehouse not found.");
      }

      const product = productResult.rows[0];
      const warehouse = warehouseResult.rows[0];

      await changeStock(
        client,
        product.product_id,
        warehouseId,
        quantity,
        "IN",
        "WAREHOUSE_ADD",
        "Added from warehouse inventory"
      );

      const stockResult = await client.query<{
        quantity: number | string;
      }>(
        `
          SELECT quantity
          FROM stock
          WHERE product_id = $1
            AND warehouse_id = $2
        `,
        [product.product_id, warehouseId]
      );

      await client.query("COMMIT");

      return res.status(201).json({
        message: "Product added to warehouse successfully.",
        productSku: product.sku,
        productName: product.name,
        warehouseId,
        warehouseName: warehouse.name,
        quantity: toNumber(stockResult.rows[0]?.quantity),
        addedQuantity: quantity,
      });
    } catch (error: unknown) {
      await client.query("ROLLBACK");

      const databaseError = getDatabaseError(error);

      console.error("Add warehouse stock error:", error);

      if (databaseError?.code === "23514") {
        return res.status(400).json({
          message: "The stock change violates a database constraint.",
        });
      }

      if (databaseError?.code === "23503") {
        return res.status(400).json({
          message: "The selected product or warehouse does not exist.",
        });
      }

      return res.status(400).json({
        message: getErrorMessage(error),
      });
    } finally {
      client.release();
    }
  }
);

// CREATE warehouse
router.post("/", async (req: Request, res: Response) => {
  const body = req.body as WarehouseBody;

  if (!isNonEmptyString(body.name) || !isNonEmptyString(body.city)) {
    return res.status(400).json({
      message: "Warehouse name and city are required.",
    });
  }

  try {
    const result = await pool.query<WarehouseRow>(
      `
        INSERT INTO warehouses (name, city)
        VALUES ($1, $2)
        RETURNING
          warehouse_id AS id,
          name,
          city
      `,
      [body.name.trim(), body.city.trim()]
    );

    return res.status(201).json({
      ...result.rows[0],
      totalStock: 0,
      productCount: 0,
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Create warehouse error:", error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        message: "A warehouse with this name already exists.",
      });
    }

    return res.status(500).json({
      message: "Failed to create warehouse.",
    });
  }
});

// UPDATE warehouse
router.put("/:id", async (req: Request, res: Response) => {
  const warehouseId = Number(req.params.id);
  const body = req.body as WarehouseBody;

  if (!isPositiveInteger(warehouseId)) {
    return res.status(400).json({
      message: "Invalid warehouse ID.",
    });
  }

  if (!isNonEmptyString(body.name) || !isNonEmptyString(body.city)) {
    return res.status(400).json({
      message: "Warehouse name and city are required.",
    });
  }

  try {
    const result = await pool.query<WarehouseRow>(
      `
        UPDATE warehouses
        SET
          name = $1,
          city = $2
        WHERE warehouse_id = $3
        RETURNING
          warehouse_id AS id,
          name,
          city
      `,
      [body.name.trim(), body.city.trim(), warehouseId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Warehouse not found.",
      });
    }

    return res.json(result.rows[0]);
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Update warehouse error:", error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        message: "A warehouse with this name already exists.",
      });
    }

    return res.status(500).json({
      message: "Failed to update warehouse.",
    });
  }
});

// DELETE warehouse
router.delete("/:id", async (req: Request, res: Response) => {
  const warehouseId = Number(req.params.id);

  if (!isPositiveInteger(warehouseId)) {
    return res.status(400).json({
      message: "Invalid warehouse ID.",
    });
  }

  try {
    const result = await pool.query<WarehouseIdRow>(
      `
        DELETE FROM warehouses
        WHERE warehouse_id = $1
        RETURNING warehouse_id
      `,
      [warehouseId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Warehouse not found.",
      });
    }

    return res.json({
      message: "Warehouse deleted successfully.",
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Delete warehouse error:", error);

    if (databaseError?.code === "23503") {
      return res.status(409).json({
        message:
          "Warehouse has stock or movement/order history and cannot be deleted.",
      });
    }

    return res.status(500).json({
      message: "Failed to delete warehouse.",
    });
  }
});

export default router;
