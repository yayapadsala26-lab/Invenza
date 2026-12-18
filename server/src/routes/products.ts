
import { Router } from "express";
import pool from "../config/db";

const router = Router();

const toNumber = (value: unknown, fallback = 0): number => {
  const result = Number(value);
  return Number.isFinite(result) ? result : fallback;
};

const isPositiveInteger = (value: number) =>
  Number.isInteger(value) && value > 0;

const isNonNegativeInteger = (value: number) =>
  Number.isInteger(value) && value >= 0;

// GET all products with pagination, search and inventory summary
router.get("/", async (req, res) => {
  try {
    const searchText = String(req.query.search ?? "").trim();
    const search = `%${searchText}%`;

    const pageSize = Math.min(
      100,
      Math.max(1, Math.floor(toNumber(req.query.pageSize, 10)))
    );

    const requestedPage = Math.max(
      1,
      Math.floor(toNumber(req.query.page, 1))
    );

    const where = `
      ($1 = '%%'
        OR p.sku ILIKE $1
        OR p.name ILIKE $1
        OR COALESCE(cat.name, 'Uncategorized') ILIKE $1)
    `;

    const count = await pool.query(
      `
        SELECT COUNT(*)::int AS total
        FROM products p
        LEFT JOIN categories cat
          ON cat.category_id = p.category_id
        WHERE ${where}
      `,
      [search]
    );

    const totalItems = Number(count.rows[0].total);
    const totalPages = Math.ceil(totalItems / pageSize);
    const page = totalPages
      ? Math.min(requestedPage, totalPages)
      : 1;

    const data = await pool.query(
      `
        SELECT
          p.product_id AS id,
          p.sku,
          p.name,
          COALESCE(cat.name, 'Uncategorized') AS category,
          p.unit_price AS price,
          COALESCE(SUM(s.quantity), 0)::int AS stock,
          p.reorder_level AS "reorderLevel"
        FROM products p
        LEFT JOIN categories cat
          ON cat.category_id = p.category_id
        LEFT JOIN stock s
          ON s.product_id = p.product_id
        WHERE ${where}
        GROUP BY p.product_id, cat.name
        ORDER BY p.created_at DESC
        LIMIT $2 OFFSET $3
      `,
      [search, pageSize, (page - 1) * pageSize]
    );

    const summary = await pool.query(`
      SELECT
        COUNT(*)::int AS total_products,
        COALESCE(SUM(qty), 0)::int AS total_stock,
        COUNT(*) FILTER (
          WHERE qty > 0 AND qty <= reorder_level
        )::int AS low_stock,
        COUNT(*) FILTER (
          WHERE qty = 0
        )::int AS out_of_stock,
        COALESCE(SUM(qty * unit_price), 0)::numeric AS total_value
      FROM (
        SELECT
          p.product_id,
          p.unit_price,
          p.reorder_level,
          COALESCE(SUM(s.quantity), 0) AS qty
        FROM products p
        LEFT JOIN stock s
          ON s.product_id = p.product_id
        GROUP BY p.product_id
      ) inventory
    `);

    const x = summary.rows[0];

    res.json({
      data: data.rows.map((product: any) => ({
        ...product,
        price: toNumber(product.price),
        stock: toNumber(product.stock),
      })),
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
      },
      summary: {
        totalProducts: toNumber(x.total_products),
        totalStock: toNumber(x.total_stock),
        lowStock: toNumber(x.low_stock),
        outOfStock: toNumber(x.out_of_stock),
        totalValue: toNumber(x.total_value),
      },
    });
  } catch (error) {
    console.error("Fetch products error:", error);
    res.status(500).json({
      message: "Failed to fetch products.",
    });
  }
});

// CREATE product
router.post("/", async (req, res) => {
  const {
    sku,
    name,
    category,
    price,
    stock = 0,
    reorderLevel = 10,
    warehouseId,
  } = req.body;

  const productPrice = toNumber(price, -1);
  const quantity = toNumber(stock, -1);
  const reorder = toNumber(reorderLevel, -1);

  if (
    ![sku, name, category].every(
      (value) => typeof value === "string" && value.trim()
    ) ||
    productPrice <= 0||
    !Number.isFinite(productPrice) ||
    !isNonNegativeInteger(quantity) ||
    !isNonNegativeInteger(reorder)
  ) {
    return res.status(400).json({
      message:
        "Provide a valid SKU, name, category, price, stock and reorder level.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query(
      `
        INSERT INTO categories (name)
        VALUES ($1)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING category_id
      `,
      [category.trim()]
    );

    const productResult = await client.query(
      `
        INSERT INTO products (
          sku,
          name,
          category_id,
          unit_price,
          reorder_level
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
          product_id AS id,
          sku,
          name,
          unit_price AS price
      `,
      [
        sku.trim(),
        name.trim(),
        categoryResult.rows[0].category_id,
        productPrice,
        reorder,
      ]
    );

    const productId = productResult.rows[0].id;

    if (quantity > 0) {
      let selectedWarehouseId: number;

      if (warehouseId !== undefined && warehouseId !== null && warehouseId !== "") {
        selectedWarehouseId = toNumber(warehouseId, -1);

        if (!isPositiveInteger(selectedWarehouseId)) {
          throw new Error("Invalid warehouse selected.");
        }
      } else {
        const warehouseResult = await client.query(`
          SELECT warehouse_id
          FROM warehouses
          ORDER BY warehouse_id
          LIMIT 1
        `);

        selectedWarehouseId =
          warehouseResult.rows[0]?.warehouse_id;
      }

      if (!selectedWarehouseId) {
        throw new Error(
          "Create a warehouse before adding opening stock."
        );
      }

      const warehouseCheck = await client.query(
        `
          SELECT warehouse_id
          FROM warehouses
          WHERE warehouse_id = $1
        `,
        [selectedWarehouseId]
      );

      if (!warehouseCheck.rowCount) {
        throw new Error("Selected warehouse was not found.");
      }

      await client.query(
        `
          INSERT INTO stock (
            product_id,
            warehouse_id,
            quantity
          )
          VALUES ($1, $2, $3)
        `,
        [productId, selectedWarehouseId, quantity]
      );

      await client.query(
        `
          INSERT INTO stock_movements (
            product_id,
            warehouse_id,
            movement_type,
            quantity_change,
            reference,
            notes
          )
          VALUES ($1, $2, 'IN', $3, 'OPENING', 'Opening stock')
        `,
        [productId, selectedWarehouseId, quantity]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      ...productResult.rows[0],
      price: productPrice,
      category: category.trim(),
      stock: quantity,
      reorderLevel: reorder,
    });
  } catch (error: any) {
    await client.query("ROLLBACK");

    console.error("Create product error:", error);

    if (error.code === "23505") {
      return res.status(409).json({
        message: "SKU already exists.",
      });
    }

    res.status(400).json({
      message: error.message || "Failed to create product.",
    });
  } finally {
    client.release();
  }
});

// UPDATE product
router.put("/:sku", async (req, res) => {
  const { name, category, price, stock, reorderLevel } = req.body;

  const productPrice = toNumber(price, -1);
  const reorder = toNumber(reorderLevel, 10);

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof category !== "string" ||
    !category.trim() ||
    !Number.isFinite(productPrice) ||
    productPrice <= 0 ||
    !isNonNegativeInteger(reorder)
  ) {
    return res.status(400).json({
      message: "Provide valid product details.",
    });
  }

  const requestedStock =
    stock === undefined ? undefined : toNumber(stock, -1);

  if (
    requestedStock !== undefined &&
    !isNonNegativeInteger(requestedStock)
  ) {
    return res.status(400).json({
      message: "Stock must be a non-negative whole number.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const categoryResult = await client.query(
      `
        INSERT INTO categories (name)
        VALUES ($1)
        ON CONFLICT (name)
        DO UPDATE SET name = EXCLUDED.name
        RETURNING category_id
      `,
      [category.trim()]
    );

    const updateResult = await client.query(
      `
        UPDATE products
        SET
          name = $1,
          category_id = $2,
          unit_price = $3,
          reorder_level = $4,
          updated_at = NOW()
        WHERE sku = $5
        RETURNING
          product_id AS id,
          sku,
          name,
          unit_price AS price
      `,
      [
        name.trim(),
        categoryResult.rows[0].category_id,
        productPrice,
        reorder,
        req.params.sku,
      ]
    );

    if (!updateResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Product not found.",
      });
    }

    const product = updateResult.rows[0];

    // Update total stock safely across all warehouses.
    if (requestedStock !== undefined) {
      const stockResult = await client.query(
        `
          SELECT warehouse_id, quantity
          FROM stock
          WHERE product_id = $1
          ORDER BY warehouse_id
          FOR UPDATE
        `,
        [product.id]
      );

      const stockRows = stockResult.rows.map((row: any) => ({
        warehouseId: Number(row.warehouse_id),
        quantity: Number(row.quantity),
      }));

      const currentTotal = stockRows.reduce(
        (total: number, row: any) => total + row.quantity,
        0
      );

      let difference = requestedStock - currentTotal;

      // Increase stock in the first existing warehouse.
      if (difference > 0) {
        let targetWarehouseId = stockRows[0]?.warehouseId;

        // If no stock row exists, use the first available warehouse.
        if (!targetWarehouseId) {
          const warehouseResult = await client.query(`
            SELECT warehouse_id
            FROM warehouses
            ORDER BY warehouse_id
            LIMIT 1
          `);

          targetWarehouseId =
            warehouseResult.rows[0]?.warehouse_id;
        }

        if (!targetWarehouseId) {
          throw new Error(
            "Create a warehouse before adding stock."
          );
        }

        const existingRow = stockRows.find(
          (row: any) => row.warehouseId === targetWarehouseId
        );

        if (existingRow) {
          await client.query(
            `
              UPDATE stock
              SET quantity = quantity + $1, updated_at = NOW()
              WHERE product_id = $2 AND warehouse_id = $3
            `,
            [difference, product.id, targetWarehouseId]
          );
        } else {
          await client.query(
            `
              INSERT INTO stock (
                product_id,
                warehouse_id,
                quantity
              )
              VALUES ($1, $2, $3)
            `,
            [product.id, targetWarehouseId, difference]
          );
        }

        await client.query(
          `
            INSERT INTO stock_movements (
              product_id,
              warehouse_id,
              movement_type,
              quantity_change,
              reference,
              notes
            )
            VALUES ($1, $2, 'ADJUST', $3, 'PRODUCT_EDIT', 'Product stock edited')
          `,
          [product.id, targetWarehouseId, difference]
        );
      }

      // Reduce stock across warehouses without making any quantity negative.
      if (difference < 0) {
        let remainingToRemove = Math.abs(difference);

        for (const row of stockRows) {
          if (remainingToRemove <= 0) break;

          const amountToRemove = Math.min(
            row.quantity,
            remainingToRemove
          );

          if (amountToRemove <= 0) continue;

          await client.query(
            `
              UPDATE stock
              SET quantity = quantity - $1, updated_at = NOW()
              WHERE product_id = $2 AND warehouse_id = $3
            `,
            [
              amountToRemove,
              product.id,
              row.warehouseId,
            ]
          );

          await client.query(
            `
              INSERT INTO stock_movements (
                product_id,
                warehouse_id,
                movement_type,
                quantity_change,
                reference,
                notes
              )
              VALUES ($1, $2, 'ADJUST', $3, 'PRODUCT_EDIT', 'Product stock edited')
            `,
            [
              product.id,
              row.warehouseId,
              -amountToRemove,
            ]
          );

          remainingToRemove -= amountToRemove;
        }

        if (remainingToRemove > 0) {
          throw new Error(
            "Unable to update stock. Please refresh and try again."
          );
        }
      }
    }

    const totalResult = await client.query(
      `
        SELECT COALESCE(SUM(quantity), 0)::int AS stock
        FROM stock
        WHERE product_id = $1
      `,
      [product.id]
    );

    await client.query("COMMIT");

    res.json({
      ...product,
      price: productPrice,
      category: category.trim(),
      stock: Number(totalResult.rows[0].stock),
      reorderLevel: reorder,
    });
  } catch (error: any) {
    await client.query("ROLLBACK");

    console.error("Update product error:", error);

    res.status(error.code === "23505" ? 409 : 400).json({
      message:
        error.code === "23505"
          ? "A product with this information already exists."
          : error.message || "Failed to update product.",
    });
  } finally {
    client.release();
  }
});

// DELETE product
router.delete("/:sku", async (req, res) => {
  try {
    const result = await pool.query(
      `
        DELETE FROM products
        WHERE sku = $1
        RETURNING product_id
      `,
      [req.params.sku]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Product not found.",
      });
    }

    res.json({
      message: "Product deleted successfully.",
    });
  } catch (error: any) {
    console.error("Delete product error:", error);

    res.status(error.code === "23503" ? 409 : 500).json({
      message:
        error.code === "23503"
          ? "Product has order or movement history and cannot be deleted."
          : "Failed to delete product.",
    });
  }
});

export default router;
