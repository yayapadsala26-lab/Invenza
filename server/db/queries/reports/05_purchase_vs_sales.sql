-- Monthly purchase versus sales

WITH monthly_purchases AS (
    SELECT
        DATE_TRUNC('month', po.order_date) AS month,
        SUM(poi.quantity * poi.unit_price) AS purchase_value
    FROM purchase_orders po
    JOIN purchase_order_items poi
        ON poi.purchase_order_id = po.purchase_order_id
    WHERE po.status = 'Received'
    GROUP BY DATE_TRUNC('month', po.order_date)
),
monthly_sales AS (
    SELECT
        DATE_TRUNC('month', so.order_date) AS month,
        SUM(soi.quantity * soi.unit_price) AS sales_value
    FROM sales_orders so
    JOIN sales_order_items soi
        ON soi.sales_order_id = so.sales_order_id
    WHERE so.status = 'Completed'
    GROUP BY DATE_TRUNC('month', so.order_date)
)
SELECT
    COALESCE(p.month, s.month) AS month,
    COALESCE(p.purchase_value, 0) AS purchase_value,
    COALESCE(s.sales_value, 0) AS sales_value
FROM monthly_purchases p
FULL OUTER JOIN monthly_sales s
    ON p.month = s.month
ORDER BY month;