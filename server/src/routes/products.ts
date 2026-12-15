
import { Router } from "express";
import pool from "../config/db";

const router = Router();

// GET all products with their combined stock across every warehouse.
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.id,
        p.sku,
        p.name,
        COALESCE(c.name, 'Other') AS category,
        p.price,
        COALESCE(SUM(si.quantity), 0)::int AS stock
      FROM "Product" p
      LEFT JOIN "Category" c
        ON c.id = p."categoryId"
      LEFT JOIN "StockItem" si
        ON si."productId" = p.id
      GROUP BY p.id, p.sku, p.name, c.name, p.price, p."createdAt"
      ORDER BY p."createdAt" DESC
    `);

    res.json(
      result.rows.map((product) => ({
        ...product,
        price: Number(product.price),
        stock: Number(product.stock),
      }))
    );
  } catch (error) {
    console.error("Fetch products error:", error);
    res.status(500).json({
      message: "Failed to fetch products.",
    });
  }
});

// ADD a new product.
router.post("/", async (req, res) => {
  const { sku, name, category, price } = req.body;

  if (
    typeof sku !== "string" || !sku.trim() ||
    typeof name !== "string" || !name.trim() ||
    typeof category !== "string" || !category.trim() ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    res.status(400).json({
      message: "Please provide valid product details.",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query(
      `
        INSERT INTO "Category" (name, description, "createdAt", "updatedAt")
        VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `,
      [category.trim(), ""]
    );

    const categoryId = categoryResult.rows[0].id;

    const productResult = await client.query(
      `
        INSERT INTO "Product"
          (sku, name, "categoryId", price, stock, "createdAt", "updatedAt")
        VALUES ($1, $2, $3, $4, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id, sku, name, price
      `,
      [sku.trim(), name.trim(), categoryId, Number(price)]
    );

    await client.query("COMMIT");

    res.status(201).json({
      ...productResult.rows[0],
      category: category.trim(),
      price: Number(productResult.rows[0].price),
      stock: 0,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Create product error:", error);

    const message =
      error instanceof Error && error.message.includes("unique")
        ? "This product SKU or name already exists."
        : "Failed to create product. Please check the product details.";

    res.status(409).json({ message });
  } finally {
    client.release();
  }
});

// UPDATE product details. Stock is controlled through the Stock page.
router.put("/:sku", async (req, res) => {
  const sku = String(req.params.sku);
  const { name, category, price } = req.body;

  if (
    typeof name !== "string" || !name.trim() ||
    typeof category !== "string" || !category.trim() ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    res.status(400).json({
      message: "Please provide valid product details.",
    });
    return;
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query(
      `
        INSERT INTO "Category" (name, description, "createdAt", "updatedAt")
        VALUES ($1, $2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING id
      `,
      [category.trim(), ""]
    );

    const result = await client.query(
      `
        UPDATE "Product"
        SET
          name = $1,
          "categoryId" = $2,
          price = $3,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE sku = $4
        RETURNING id, sku, name, price
      `,
      [name.trim(), categoryResult.rows[0].id, Number(price), sku]
    );

    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const stockResult = await client.query(
      `
        SELECT COALESCE(SUM(quantity), 0)::int AS stock
        FROM "StockItem"
        WHERE "productId" = $1
      `,
      [result.rows[0].id]
    );

    await client.query("COMMIT");

    res.json({
      ...result.rows[0],
      category: category.trim(),
      price: Number(result.rows[0].price),
      stock: Number(stockResult.rows[0].stock),
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Update product error:", error);
    res.status(500).json({
      message: "Failed to update product.",
    });
  } finally {
    client.release();
  }
});

// DELETE product only when it has no related inventory or order records.
router.delete("/:sku", async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query(
      `SELECT id FROM "Product" WHERE sku = $1 FOR UPDATE`,
      [String(req.params.sku)]
    );

    if (productResult.rowCount === 0) {
      await client.query("ROLLBACK");
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const productId = productResult.rows[0].id;

    const dependencies = await client.query(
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
      res.status(409).json({
        message:
          "This product cannot be deleted because it is linked to stock, movement history, or orders.",
      });
      return;
    }

    await client.query(
      `DELETE FROM "Product" WHERE id = $1`,
      [productId]
    );

    await client.query("COMMIT");

    res.json({ message: "Product deleted successfully." });
  } catch (error) {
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
