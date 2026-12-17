
import { Router, Request, Response } from "express";
import pool from "../config/db";

const router = Router();

// Validate optional month parameter (YYYY-MM)
function getMonth(req: Request): string | null | false {
  const month = req.query.month;

  if (month === undefined) return null;

  if (
    typeof month !== "string" ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
  ) {
    return false;
  }

  return month;
}

// 1. STOCK VALUE PER WAREHOUSE
router.get("/stock-value", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      WITH warehouse_values AS (
        SELECT
          w."id" AS "warehouseId",
          w."name" AS "warehouseName",
          w."city",
          COALESCE(SUM(si."quantity"), 0)::int AS "totalQuantity",
          ROUND(
            COALESCE(SUM(si."quantity" * p."price"), 0),
            2
          ) AS "totalStockValue",
          COUNT(DISTINCT si."productId")::int AS "totalProducts"
        FROM "Warehouse" w
        LEFT JOIN "StockItem" si
          ON si."warehouseId" = w."id"
        LEFT JOIN "Product" p
          ON p."id" = si."productId"
        GROUP BY w."id", w."name", w."city"
      )
      SELECT
        *,
        ROUND(
          100.0 * "totalStockValue" /
          NULLIF(SUM("totalStockValue") OVER (), 0),
          2
        ) AS "stockValuePercentage"
      FROM warehouse_values
      ORDER BY "totalStockValue" DESC
    `);

    res.json({
      success: true,
      report: "Stock Value per Warehouse",
      data: result.rows,
    });
  } catch (error) {
    console.error("Stock value report error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to generate stock value report.",
    });
  }
});

// 2. TOP 10 SELLING PRODUCTS
router.get("/top-products", async (req: Request, res: Response) => {
  try {
    const month = getMonth(req);

    if (month === false) {
      return res.status(400).json({
        success: false,
        message: "Invalid month. Use YYYY-MM format.",
      });
    }

    const result = await pool.query(
      `
      WITH product_sales AS (
        SELECT
          p."id" AS "productId",
          p."sku",
          p."name" AS "productName",
          COALESCE(c."name", 'Uncategorized') AS "category",
          SUM(soi."quantity")::int AS "unitsSold",
          ROUND(SUM(soi."quantity" * soi."unitPrice"), 2) AS "totalSales"
        FROM "SalesOrderItem" soi
        INNER JOIN "SalesOrder" so
          ON so."id" = soi."salesOrderId"
        INNER JOIN "Product" p
          ON p."id" = soi."productId"
        LEFT JOIN "Category" c
          ON c."id" = p."categoryId"
        WHERE so."status" = 'Completed'
          AND (
            $1::text IS NULL
            OR (
              so."orderDate" >= TO_DATE($1, 'YYYY-MM')
              AND so."orderDate" < TO_DATE($1, 'YYYY-MM') + INTERVAL '1 month'
            )
          )
        GROUP BY p."id", p."sku", p."name", c."name"
      ),
      ranked_products AS (
        SELECT
          *,
          RANK() OVER (
            ORDER BY "unitsSold" DESC
          ) AS "salesRank"
        FROM product_sales
      )
      SELECT *
      FROM ranked_products
      ORDER BY "unitsSold" DESC, "totalSales" DESC
      LIMIT 10
      `,
      [month]
    );

    res.json({
      success: true,
      report: "Top 10 Selling Products",
      month: month || "All time",
      data: result.rows,
    });
  } catch (error) {
    console.error("Top products report error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to generate top products report.",
    });
  }
});

// 3. SLOW-MOVING PRODUCTS
router.get("/slow-moving", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        p."id" AS "productId",
        p."sku",
        p."name" AS "productName",
        COALESCE(c."name", 'Uncategorized') AS "category",
        p."stock",
        p."price",
        MAX(so."orderDate") AS "lastSaleDate",
        CASE
          WHEN MAX(so."orderDate") IS NULL THEN NULL
          ELSE CURRENT_DATE - MAX(so."orderDate")::date
        END AS "daysSinceLastSale"
      FROM "Product" p
      LEFT JOIN "Category" c
        ON c."id" = p."categoryId"
      LEFT JOIN "SalesOrderItem" soi
        ON soi."productId" = p."id"
      LEFT JOIN "SalesOrder" so
        ON so."id" = soi."salesOrderId"
        AND so."status" = 'Completed'
      WHERE p."stock" > 0
      GROUP BY
        p."id",
        p."sku",
        p."name",
        c."name",
        p."stock",
        p."price"
      HAVING
        MAX(so."orderDate") IS NULL
        OR MAX(so."orderDate") < NOW() - INTERVAL '90 days'
      ORDER BY "lastSaleDate" ASC NULLS FIRST
    `);

    res.json({
      success: true,
      report: "Slow-Moving Products",
      inactivityPeriod: "90 days",
      data: result.rows,
    });
  } catch (error) {
    console.error("Slow moving report error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to generate slow-moving products report.",
    });
  }
});

// 4. SUPPLIER COMPARISON
router.get(
  "/supplier-comparison",
  async (_req: Request, res: Response) => {
    try {
      const result = await pool.query(`
        WITH supplier_totals AS (
          SELECT
            s."id" AS "supplierId",
            s."name" AS "supplierName",
            s."email",
            s."city",
            COUNT(po."id")::int AS "totalOrders",
            ROUND(COALESCE(SUM(po."total"), 0), 2) AS "totalPurchaseValue",
            ROUND(COALESCE(AVG(po."total"), 0), 2) AS "averageOrderValue",
            MAX(po."orderDate") AS "lastOrderDate"
          FROM "Supplier" s
          LEFT JOIN "PurchaseOrder" po
            ON po."supplierId" = s."id"
            AND po."status" <> 'Cancelled'
          GROUP BY
            s."id",
            s."name",
            s."email",
            s."city"
        )
        SELECT
          *,
          RANK() OVER (
            ORDER BY "totalPurchaseValue" DESC
          ) AS "supplierRank"
        FROM supplier_totals
        ORDER BY "totalPurchaseValue" DESC
      `);

      res.json({
        success: true,
        report: "Supplier Comparison",
        data: result.rows,
      });
    } catch (error) {
      console.error("Supplier comparison report error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to generate supplier comparison report.",
      });
    }
  }
);

// 5. MONTHLY PURCHASES VS SALES
router.get(
  "/purchases-vs-sales",
  async (req: Request, res: Response) => {
    try {
      const month = getMonth(req);

      if (month === false) {
        return res.status(400).json({
          success: false,
          message: "Invalid month. Use YYYY-MM format.",
        });
      }

      const result = await pool.query(
        `
        WITH monthly_purchases AS (
          SELECT
            DATE_TRUNC('month', "orderDate") AS month,
            SUM("total") AS purchase_value
          FROM "PurchaseOrder"
          WHERE "status" IN ('Ordered', 'Received')
            AND (
              $1::text IS NULL
              OR DATE_TRUNC('month', "orderDate") =
                 TO_DATE($1, 'YYYY-MM')
            )
          GROUP BY DATE_TRUNC('month', "orderDate")
        ),
        monthly_sales AS (
          SELECT
            DATE_TRUNC('month', "orderDate") AS month,
            SUM("total") AS sales_value
          FROM "SalesOrder"
          WHERE "status" = 'Completed'
            AND (
              $1::text IS NULL
              OR DATE_TRUNC('month', "orderDate") =
                 TO_DATE($1, 'YYYY-MM')
            )
          GROUP BY DATE_TRUNC('month', "orderDate")
        ),
        monthly_comparison AS (
          SELECT
            COALESCE(mp.month, ms.month) AS month,
            ROUND(COALESCE(mp.purchase_value, 0), 2) AS "totalPurchases",
            ROUND(COALESCE(ms.sales_value, 0), 2) AS "totalSales",
            ROUND(
              COALESCE(ms.sales_value, 0) -
              COALESCE(mp.purchase_value, 0),
              2
            ) AS "difference"
          FROM monthly_purchases mp
          FULL OUTER JOIN monthly_sales ms
            ON mp.month = ms.month
        )
        SELECT
          TO_CHAR(month, 'YYYY-MM') AS "month",
          "totalPurchases",
          "totalSales",
          "difference",
          LAG("totalPurchases") OVER (
            ORDER BY month
          ) AS "previousMonthPurchases",
          LAG("totalSales") OVER (
            ORDER BY month
          ) AS "previousMonthSales",
          ROUND(
            "totalSales" - LAG("totalSales") OVER (ORDER BY month),
            2
          ) AS "salesChangeFromPreviousMonth",
          ROUND(
            "totalPurchases" - LAG("totalPurchases") OVER (ORDER BY month),
            2
          ) AS "purchaseChangeFromPreviousMonth"
        FROM monthly_comparison
        ORDER BY month DESC
        `,
        [month]
      );

      res.json({
        success: true,
        report: "Monthly Purchases vs Sales",
        month: month || "All months",
        data: result.rows,
      });
    } catch (error) {
      console.error("Purchases vs sales report error:", error);
      res.status(500).json({
        success: false,
        message: "Unable to generate purchases vs sales report.",
      });
    }
  }
);

// 6. LOW STOCK AND CHEAPEST SUPPLIER
router.get("/low-stock", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      WITH ranked_supplier_prices AS (
        SELECT
          poi."productId",
          s."id" AS "supplierId",
          s."name" AS "supplierName",
          poi."unitPrice" AS "cheapestPrice",
          ROW_NUMBER() OVER (
            PARTITION BY poi."productId"
            ORDER BY
              poi."unitPrice" ASC,
              po."orderDate" DESC,
              s."name" ASC
          ) AS supplier_row
        FROM "PurchaseOrderItem" poi
        INNER JOIN "PurchaseOrder" po
          ON po."id" = poi."purchaseOrderId"
        INNER JOIN "Supplier" s
          ON s."id" = po."supplierId"
        WHERE po."status" = 'Received'
      )
      SELECT
        p."id" AS "productId",
        p."sku",
        p."name" AS "productName",
        COALESCE(c."name", 'Uncategorized') AS "category",
        p."stock",
        p."reorderLevel",
        p."price",
        cheapest."supplierName",
        cheapest."supplierId",
        cheapest."cheapestPrice"
      FROM "Product" p
      LEFT JOIN "Category" c
        ON c."id" = p."categoryId"
      LEFT JOIN ranked_supplier_prices cheapest
        ON cheapest."productId" = p."id"
        AND cheapest.supplier_row = 1
      WHERE p."stock" <= p."reorderLevel"
      ORDER BY p."stock" ASC
    `);

    res.json({
      success: true,
      report: "Low Stock and Cheapest Supplier",
      data: result.rows,
    });
  } catch (error) {
    console.error("Low stock report error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to generate low stock report.",
    });
  }
});

export default router;
