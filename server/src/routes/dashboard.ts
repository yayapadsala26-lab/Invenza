
import { Router } from "express";
import pool from "../config/db";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    const [
      statistics,
      lowStockProducts,
      recentProducts,
      recentMovements,
      warehouseSummary,
      recentPurchaseOrders,
      recentSalesOrders,
    ] = await Promise.all([
      pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM products) AS "totalProducts",
          (SELECT COUNT(*)::int FROM suppliers) AS "totalSuppliers",
          (SELECT COUNT(*)::int FROM warehouses) AS "totalWarehouses",
          COALESCE((SELECT SUM(quantity) FROM stock), 0)::int AS "totalStockUnits",
          COALESCE((
            SELECT SUM(s.quantity * p.unit_price)
            FROM stock s
            JOIN products p ON p.product_id = s.product_id
          ), 0)::numeric AS "totalInventoryValue",
          (
            SELECT COUNT(*)::int
            FROM (
              SELECT p.product_id
              FROM products p
              LEFT JOIN stock s ON s.product_id = p.product_id
              GROUP BY p.product_id, p.reorder_level
              HAVING COALESCE(SUM(s.quantity), 0) > 0
                AND COALESCE(SUM(s.quantity), 0) <= p.reorder_level
            ) low
          ) AS "lowStockCount",
          (
            SELECT COUNT(*)::int
            FROM (
              SELECT p.product_id
              FROM products p
              LEFT JOIN stock s ON s.product_id = p.product_id
              GROUP BY p.product_id
              HAVING COALESCE(SUM(s.quantity), 0) = 0
            ) empty
          ) AS "outOfStockCount"
      `),

      pool.query(`
        SELECT
          p.product_id AS id,
          p.sku,
          p.name,
          c.name AS category,
          COALESCE(SUM(s.quantity), 0)::int AS stock,
          p.reorder_level AS "reorderLevel",
          p.unit_price AS price
        FROM products p
        LEFT JOIN categories c ON c.category_id = p.category_id
        LEFT JOIN stock s ON s.product_id = p.product_id
        GROUP BY p.product_id, c.name
        HAVING COALESCE(SUM(s.quantity), 0) > 0
          AND COALESCE(SUM(s.quantity), 0) <= p.reorder_level
        ORDER BY stock ASC
        LIMIT 10
      `),

      pool.query(`
        SELECT
          p.sku,
          p.name,
          c.name AS category,
          p.unit_price AS price,
          COALESCE(SUM(s.quantity), 0)::int AS stock,
          p.created_at AS "createdAt"
        FROM products p
        LEFT JOIN categories c ON c.category_id = p.category_id
        LEFT JOIN stock s ON s.product_id = p.product_id
        GROUP BY p.product_id, c.name
        ORDER BY p.created_at DESC
        LIMIT 5
      `),

      pool.query(`
        SELECT
          sm.movement_id AS id,
          sm.movement_type AS type,
          sm.quantity_change AS quantity,
          sm.created_at AS date,
          p.name AS "productName",
          p.sku,
          w.name AS "warehouseName"
        FROM stock_movements sm
        JOIN products p ON p.product_id = sm.product_id
        JOIN warehouses w ON w.warehouse_id = sm.warehouse_id
        ORDER BY sm.created_at DESC
        LIMIT 5
      `),

      pool.query(`
        SELECT
          w.warehouse_id AS id,
          w.name,
          w.city,
          COALESCE(SUM(s.quantity), 0)::int AS "totalStock",
          COUNT(s.product_id)::int AS "productCount"
        FROM warehouses w
        LEFT JOIN stock s ON s.warehouse_id = w.warehouse_id
        GROUP BY w.warehouse_id
        ORDER BY w.name
      `),

      pool.query(`
        SELECT
          po.purchase_order_id AS id,
          'PO-' || po.purchase_order_id AS "orderNumber",
          po.status,
          po.total_amount AS total,
          po.order_date AS "orderDate",
          sup.name AS "supplierName",
          NULL::text AS "warehouseName"
        FROM purchase_orders po
        JOIN suppliers sup ON sup.supplier_id = po.supplier_id
        ORDER BY po.order_date DESC
        LIMIT 5
      `),

      pool.query(`
        SELECT
          so.sales_order_id AS id,
          'SO-' || so.sales_order_id AS "orderNumber",
          so.status,
          so.total_amount AS total,
          so.order_date AS "orderDate",
          c.name AS "customerName",
          w.name AS "warehouseName"
        FROM sales_orders so
        JOIN customers c ON c.customer_id = so.customer_id
        JOIN warehouses w ON w.warehouse_id = so.warehouse_id
        ORDER BY so.order_date DESC
        LIMIT 5
      `),
    ]);

    res.json({
      success: true,
      statistics: {
        ...statistics.rows[0],
        totalInventoryValue: Number(statistics.rows[0].totalInventoryValue),
      },
      lowStockProducts: lowStockProducts.rows,
      recentProducts: recentProducts.rows,
      recentMovements: recentMovements.rows,
      warehouseSummary: warehouseSummary.rows,
      recentPurchaseOrders: recentPurchaseOrders.rows,
      recentSalesOrders: recentSalesOrders.rows,
    });
  } catch (error) {
    console.error("Dashboard API error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to load dashboard information.",
    });
  }
});

export default router;
