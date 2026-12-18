
import { Router, type Request } from "express";
import pool from "../config/db";

const router = Router();

function month(req: Request): string | null | false {
  const value = req.query.month;

  if (value === undefined) return null;

  if (
    typeof value !== "string" ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)
  ) {
    return false;
  }

  return value;
}

// 1. Stock value per warehouse
router.get("/stock-value", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        w.warehouse_id AS id,
        w.name AS warehouse,
        COALESCE(SUM(s.quantity * p.unit_price), 0)::numeric AS stock_value,
        COALESCE(SUM(s.quantity), 0)::int AS units
      FROM warehouses w
      LEFT JOIN stock s USING (warehouse_id)
      LEFT JOIN products p USING (product_id)
      GROUP BY w.warehouse_id, w.name
      ORDER BY stock_value DESC
    `);

    res.json({ data: result.rows });
  } catch (error) {
    console.error("STOCK VALUE REPORT ERROR:", error);
    res.status(500).json({ message: "Failed to generate stock value report." });
  }
});

// 2. Top 10 selling products
router.get("/top-products", async (req, res) => {
  const selectedMonth = month(req);

  if (selectedMonth === false) {
    return res.status(400).json({ message: "Month must use YYYY-MM format." });
  }

  try {
    const result = await pool.query(
      `
      SELECT
        p.product_id AS id,
        p.sku,
        p.name,
        COALESCE(SUM(soi.quantity), 0)::int AS units_sold,
        COALESCE(SUM(soi.quantity * soi.unit_price), 0)::numeric AS revenue
      FROM sales_order_items soi
      JOIN sales_orders so USING (sales_order_id)
      JOIN products p USING (product_id)
      WHERE so.status = 'Completed'
        AND (
          $1::text IS NULL
          OR TO_CHAR(so.order_date, 'YYYY-MM') = $1
        )
      GROUP BY p.product_id, p.sku, p.name
      ORDER BY units_sold DESC
      LIMIT 10
      `,
      [selectedMonth]
    );

    res.json({ data: result.rows });
  } catch (error) {
    console.error("TOP PRODUCTS REPORT ERROR:", error);
    res.status(500).json({ message: "Failed to generate top products report." });
  }
});

// 3. Products with no sales in the last 60 days
router.get("/slow-moving", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.product_id AS id,
        p.sku,
        p.name,
        COALESCE(stock_totals.stock, 0)::int AS stock,
        sales.last_sale
      FROM products p
      LEFT JOIN (
        SELECT
          product_id,
          SUM(quantity) AS stock
        FROM stock
        GROUP BY product_id
      ) stock_totals USING (product_id)
      LEFT JOIN (
        SELECT
          soi.product_id,
          MAX(so.order_date) AS last_sale
        FROM sales_order_items soi
        JOIN sales_orders so USING (sales_order_id)
        WHERE so.status = 'Completed'
        GROUP BY soi.product_id
      ) sales USING (product_id)
      WHERE sales.last_sale IS NULL
         OR sales.last_sale < NOW() - INTERVAL '60 days'
      ORDER BY sales.last_sale NULLS FIRST
    `);

    res.json({ data: result.rows });
  } catch (error) {
    console.error("SLOW MOVING REPORT ERROR:", error);
    res.status(500).json({ message: "Failed to generate slow-moving report." });
  }
});

// 4. Supplier comparison
router.get("/supplier-comparison", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        s.supplier_id AS id,
        s.name,
        COUNT(ps.product_id)::int AS products,
        ROUND(AVG(ps.supplier_price), 2) AS average_price,
        ROUND(AVG(ps.lead_time_days), 1) AS average_lead_time
      FROM suppliers s
      LEFT JOIN product_suppliers ps USING (supplier_id)
      GROUP BY s.supplier_id, s.name
      ORDER BY average_price NULLS LAST
    `);

    res.json({ data: result.rows });
  } catch (error) {
    console.error("SUPPLIER COMPARISON REPORT ERROR:", error);
    res.status(500).json({ message: "Failed to generate supplier comparison." });
  }
});

// 5. Monthly purchases versus sales
router.get("/purchases-vs-sales", async (req, res) => {
  const selectedMonth = month(req);

  if (selectedMonth === false) {
    return res.status(400).json({ message: "Month must use YYYY-MM format." });
  }

  try {
    const result = await pool.query(
      `
      WITH months AS (
        SELECT generate_series(
          DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 months',
          DATE_TRUNC('month', CURRENT_DATE),
          INTERVAL '1 month'
        ) AS month_start
      ),

      purchases AS (
        SELECT
          DATE_TRUNC('month', order_date) AS month_start,
          SUM(total_amount) AS amount
        FROM purchase_orders
        WHERE status <> 'Cancelled'
        GROUP BY DATE_TRUNC('month', order_date)
      ),

      sales AS (
        SELECT
          DATE_TRUNC('month', order_date) AS month_start,
          SUM(total_amount) AS amount
        FROM sales_orders
        WHERE status = 'Completed'
        GROUP BY DATE_TRUNC('month', order_date)
      )

      SELECT
        TO_CHAR(m.month_start, 'YYYY-MM') AS month,
        COALESCE(p.amount, 0)::numeric AS purchases,
        COALESCE(s.amount, 0)::numeric AS sales
      FROM months m
      LEFT JOIN purchases p
        ON p.month_start = m.month_start
      LEFT JOIN sales s
        ON s.month_start = m.month_start
      WHERE (
        $1::text IS NULL
        OR TO_CHAR(m.month_start, 'YYYY-MM') = $1
      )
      ORDER BY m.month_start
      `,
      [selectedMonth]
    );

    res.json({ data: result.rows });
  } catch (error) {
    console.error("PURCHASES VS SALES REPORT ERROR:", error);

    res.status(500).json({
      message: "Failed to generate purchase versus sales report.",
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// 6. Products below reorder level
router.get("/low-stock", async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.product_id AS id,
        p.sku,
        p.name,
        p.reorder_level,
        COALESCE(SUM(st.quantity), 0)::int AS current_stock,
        MIN(ps.supplier_price) AS cheapest_supplier_price,
        (ARRAY_AGG(s.name ORDER BY ps.supplier_price))[1] AS cheapest_supplier
      FROM products p
      LEFT JOIN stock st USING (product_id)
      LEFT JOIN product_suppliers ps USING (product_id)
      LEFT JOIN suppliers s USING (supplier_id)
      GROUP BY p.product_id, p.sku, p.name, p.reorder_level
      HAVING COALESCE(SUM(st.quantity), 0) <= p.reorder_level
      ORDER BY current_stock
    `);

    res.json({ data: result.rows });
  } catch (error) {
    console.error("LOW STOCK REPORT ERROR:", error);
    res.status(500).json({ message: "Failed to generate low stock report." });
  }
});

export default router;
