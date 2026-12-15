
import { Router } from "express";
import pool from "../config/db";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    const [
      productStats,
      supplierStats,
      warehouseStats,
      stockStats,
      lowStockResult,
      recentProducts,
      recentMovements,
      warehouseSummary,
      recentPurchaseOrders,
      recentSalesOrders,
    ] = await Promise.all([
      // Product statistics
      pool.query(`
        SELECT
          COUNT(*)::int AS "totalProducts",
          COALESCE(SUM(price * stock), 0)::numeric AS "totalInventoryValue",
          COUNT(*) FILTER (WHERE stock = 0)::int AS "outOfStockCount"
        FROM "Product"
      `),

      // Supplier count
      pool.query(`
        SELECT COUNT(*)::int AS "totalSuppliers"
        FROM "Supplier"
      `),

      // Warehouse count
      pool.query(`
        SELECT COUNT(*)::int AS "totalWarehouses"
        FROM "Warehouse"
      `),

      // Total stock across warehouses
      pool.query(`
        SELECT COALESCE(SUM(quantity), 0)::int AS "totalStockUnits"
        FROM "StockItem"
      `),

      // Products that need restocking
      pool.query(`
        SELECT
          p.id,
          p.sku,
          p.name,
          COALESCE(c.name, 'Other') AS category,
          p.stock,
          p."reorderLevel",
          p.price
        FROM "Product" p
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE p.stock > 0
          AND p.stock <= GREATEST(p."reorderLevel", 10)
        ORDER BY p.stock ASC
        LIMIT 10
      `),

      // Recently added products
      pool.query(`
        SELECT
          p.sku,
          p.name,
          COALESCE(c.name, 'Other') AS category,
          p.price,
          p.stock,
          p."createdAt"
        FROM "Product" p
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        ORDER BY p."createdAt" DESC
        LIMIT 5
      `),

      // Recent stock movements
      pool.query(`
        SELECT
          sm.id,
          sm.type,
          sm.quantity,
          sm.date,
          p.name AS "productName",
          p.sku,
          w.name AS "warehouseName"
        FROM "StockMovement" sm
        INNER JOIN "Product" p ON p.id = sm."productId"
        INNER JOIN "Warehouse" w ON w.id = sm."warehouseId"
        ORDER BY sm.date DESC
        LIMIT 5
      `),

      // Stock in each warehouse
      pool.query(`
        SELECT
          w.id,
          w.name,
          w.city,
          COALESCE(SUM(si.quantity), 0)::int AS "totalStock",
          COUNT(si.id)::int AS "productCount"
        FROM "Warehouse" w
        LEFT JOIN "StockItem" si ON si."warehouseId" = w.id
        GROUP BY w.id, w.name, w.city
        ORDER BY w.name ASC
      `),

      // Recent purchase orders
      pool.query(`
        SELECT
          po.id,
          po."orderNumber",
          po.status,
          po.total,
          po."orderDate",
          s.name AS "supplierName",
          w.name AS "warehouseName"
        FROM "PurchaseOrder" po
        INNER JOIN "Supplier" s ON s.id = po."supplierId"
        INNER JOIN "Warehouse" w ON w.id = po."warehouseId"
        ORDER BY po."orderDate" DESC
        LIMIT 5
      `),

      // Recent sales orders
      pool.query(`
        SELECT
          so.id,
          so."orderNumber",
          so.status,
          so.total,
          so."orderDate",
          so."customerName",
          w.name AS "warehouseName"
        FROM "SalesOrder" so
        INNER JOIN "Warehouse" w ON w.id = so."warehouseId"
        ORDER BY so."orderDate" DESC
        LIMIT 5
      `),
    ]);

    const totalProducts = productStats.rows[0].totalProducts;

    const lowStockCount = await pool.query(`
      SELECT COUNT(*)::int AS count
      FROM "Product"
      WHERE stock > 0
        AND stock <= GREATEST("reorderLevel", 10)
    `);

    res.json({
      success: true,

      statistics: {
        totalProducts,
        totalSuppliers: supplierStats.rows[0].totalSuppliers,
        totalWarehouses: warehouseStats.rows[0].totalWarehouses,
        totalStockUnits: stockStats.rows[0].totalStockUnits,
        lowStockCount: lowStockCount.rows[0].count,
        outOfStockCount: productStats.rows[0].outOfStockCount,
        totalInventoryValue: Number(
          productStats.rows[0].totalInventoryValue
        ),
      },

      lowStockProducts: lowStockResult.rows,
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
