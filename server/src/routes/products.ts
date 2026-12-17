
import { Router, type Request, type Response } from "express";
import pool from "../config/db";

import type {
  ProductListRow,
  ProductSummaryRow,
  ProductMutationRow,
  ProductInput,
  ProductDependencyRow,
} from "../shared-types";

const router = Router();

// GET PRODUCTS WITH SEARCH, PAGINATION AND STATISTICS
router.get("/", async (req: Request, res: Response) => {
  try {
    const search = String(req.query.search ?? "").trim();

    const requestedPage = Math.max(
      1,
      Number.parseInt(String(req.query.page ?? "1"), 10) || 1
    );

    const pageSize = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(String(req.query.pageSize ?? "10"), 10) || 10
      )
    );

    const searchValue = `%${search}%`;

    const countResult = await pool.query<{ total: number }>(
      `
        SELECT COUNT(*)::int AS total
        FROM "Product" p
        LEFT JOIN "Category" c
          ON c.id = p."categoryId"
        WHERE
          p.sku ILIKE $1
          OR p.name ILIKE $1
          OR COALESCE(c.name, 'Other') ILIKE $1
      `,
      [searchValue]
    );

    const totalItems = Number(countResult.rows[0].total);
    const totalPages = Math.ceil(totalItems / pageSize);

    const page =
      totalPages === 0 ? 1 : Math.min(requestedPage, totalPages);

    const offset = (page - 1) * pageSize;

    const result = await pool.query<ProductListRow>(
      `
        SELECT
          p.id,
          p.sku,
          p.name,
          COALESCE(c.name, 'Other') AS category,
          p.price,
          COALESCE(p."panelStock", 0)::int AS stock
        FROM "Product" p
        LEFT JOIN "Category" c
          ON c.id = p."categoryId"
        WHERE
          p.sku ILIKE $1
          OR p.name ILIKE $1
          OR COALESCE(c.name, 'Other') ILIKE $1
        ORDER BY p."createdAt" DESC
        LIMIT $2 OFFSET $3
      `,
      [searchValue, pageSize, offset]
    );

    const summaryResult = await pool.query<ProductSummaryRow>(`
      SELECT
        COUNT(*)::int AS total_products,
        COALESCE(SUM(COALESCE("panelStock", 0)), 0)::int AS total_stock,
        COUNT(*) FILTER (
          WHERE COALESCE("panelStock", 0) > 0
            AND COALESCE("panelStock", 0) <= 10
        )::int AS low_stock,
        COUNT(*) FILTER (
          WHERE COALESCE("panelStock", 0) = 0
        )::int AS out_of_stock,
        COALESCE(
          SUM(price * COALESCE("panelStock", 0)),
          0
        )::numeric AS total_value
      FROM "Product"
    `);

    const summary = summaryResult.rows[0];

    res.json({
      data: result.rows.map((product) => ({
        ...product,
        price: Number(product.price),
        stock: Number(product.stock),
      })),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
      },
      summary: {
        totalProducts: Number(summary.total_products),
        totalStock: Number(summary.total_stock),
        lowStock: Number(summary.low_stock),
        outOfStock: Number(summary.out_of_stock),
        totalValue: Number(summary.total_value),
      },
    });
  } catch (error: unknown) {
    console.error("Fetch products error:", error);
    res.status(500).json({
      message: "Failed to fetch products.",
    });
  }
});

// ADD PRODUCT
router.post("/", async (req: Request, res: Response) => {
  const { sku, name, category, price, stock = 0 } =
    req.body as ProductInput;

  const openingStock = Number(stock);
  const numericPrice = Number(price);

  if (
    typeof sku !== "string" ||
    !sku.trim() ||
    typeof name !== "string" ||
    !name.trim() ||
    typeof category !== "string" ||
    !category.trim() ||
    price === undefined ||
    price === null ||
    price === "" ||
    !Number.isFinite(numericPrice) ||
    numericPrice < 0 ||
    !Number.isInteger(openingStock) ||
    openingStock < 0
  ) {
    return res.status(400).json({
      message: "Please provide valid product details and stock.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query<{ id: number }>(
      `
        INSERT INTO "Category"
          (name, description, "createdAt", "updatedAt")
        VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `,
      [category.trim(), ""]
    );

    const productResult = await client.query<ProductMutationRow>(
      `
        INSERT INTO "Product"
          (sku, name, "categoryId", price, stock, "panelStock",
           "createdAt", "updatedAt")
        VALUES ($1, $2, $3, $4, 0, $5,
                CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id, sku, name, price, "panelStock"
      `,
      [
        sku.trim(),
        name.trim(),
        categoryResult.rows[0].id,
        numericPrice,
        openingStock,
      ]
    );

    await client.query("COMMIT");

    const product = productResult.rows[0];

    res.status(201).json({
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: category.trim(),
      price: Number(product.price),
      stock: Number(product.panelStock),
    });
  } catch (error: unknown) {
    await client.query("ROLLBACK");

    console.error("Create product error:", error);

    const message =
      error instanceof Error &&
      (error.message.toLowerCase().includes("unique") ||
        error.message.includes("duplicate key"))
        ? "This product SKU or name already exists."
        : error instanceof Error
          ? error.message
          : "Failed to create product.";

    res.status(409).json({ message });
  } finally {
    client.release();
  }
});

// UPDATE PRODUCT
router.put("/:sku", async (req: Request, res: Response) => {
  const sku = String(req.params.sku);
  const { name, category, price, stock } =
    req.body as ProductInput;

  const numericPrice = Number(price);
  const numericStock = Number(stock);

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof category !== "string" ||
    !category.trim() ||
    price === undefined ||
    price === null ||
    price === "" ||
    !Number.isFinite(numericPrice) ||
    numericPrice < 0 ||
    stock === undefined ||
    stock === null ||
    stock === "" ||
    !Number.isInteger(numericStock) ||
    numericStock < 0
  ) {
    return res.status(400).json({
      message:
        "Please provide valid product details and a valid stock quantity.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query<{ id: number }>(
      `
        INSERT INTO "Category"
          (name, description, "createdAt", "updatedAt")
        VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `,
      [category.trim(), ""]
    );

    const result = await client.query<ProductMutationRow>(
      `
        UPDATE "Product"
        SET
          name = $1,
          "categoryId" = $2,
          price = $3,
          "panelStock" = $4,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE sku = $5
        RETURNING id, sku, name, price, "panelStock"
      `,
      [
        name.trim(),
        categoryResult.rows[0].id,
        numericPrice,
        numericStock,
        sku,
      ]
    );

    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Product not found.",
      });
    }

    await client.query("COMMIT");

    const product = result.rows[0];

    res.json({
      id: product.id,
      sku: product.sku,
      name: product.name,
      category: category.trim(),
      price: Number(product.price),
      stock: Number(product.panelStock),
    });
  } catch (error: unknown) {
    await client.query("ROLLBACK");

    console.error("Update product error:", error);

    res.status(500).json({
      message:
        error instanceof Error
          ? error.message
          : "Failed to update product.",
    });
  } finally {
    client.release();
  }
});

// DELETE PRODUCT
router.delete("/:sku", async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query<{ id: number }>(
      `SELECT id FROM "Product" WHERE sku = $1 FOR UPDATE`,
      [String(req.params.sku)]
    );

    if (productResult.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Product not found.",
      });
    }

    const productId = productResult.rows[0].id;

    const dependencies =
      await client.query<ProductDependencyRow>(
        `
          SELECT
            (SELECT COUNT(*) FROM "StockItem" WHERE "productId" = $1) AS stock_items,
            (SELECT COUNT(*) FROM "StockMovement" WHERE "productId" = $1) AS movements,
            (SELECT COUNT(*) FROM "PurchaseOrderItem" WHERE "productId" = $1) AS purchases,
            (SELECT COUNT(*) FROM "SalesOrderItem" WHERE "productId" = $1) AS sales
        `,
        [productId]
      );

    const linked = Object.values(dependencies.rows[0]).some(
      (count) => Number(count) > 0
    );

    if (linked) {
      await client.query("ROLLBACK");
      return res.status(409).json({
        message:
          "This product cannot be deleted because it is linked to stock, movement history, or orders.",
      });
    }

    await client.query(
      `DELETE FROM "Product" WHERE id = $1`,
      [productId]
    );

    await client.query("COMMIT");

    res.json({
      message: "Product deleted successfully.",
    });
  } catch (error: unknown) {
    await client.query("ROLLBACK");

    console.error("Delete product error:", error);

    res.status(500).json({
      message: "Failed to delete product.",
    });
  } finally {
    client.release();
  }
});

export default router;
