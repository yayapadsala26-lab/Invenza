-- Products with no sales in the last 60 days

SELECT
    p.product_id,
    p.name,
    p.sku,
    COALESCE(SUM(s.quantity), 0) AS current_stock
FROM products p
LEFT JOIN stock s
    ON s.product_id = p.product_id
WHERE NOT EXISTS (
    SELECT 1
    FROM sales_order_items soi
    JOIN sales_orders so
        ON so.sales_order_id = soi.sales_order_id
    WHERE soi.product_id = p.product_id
      AND so.status = 'Completed'
      AND so.order_date >= CURRENT_DATE - INTERVAL '60 days'
)
GROUP BY p.product_id, p.name, p.sku
ORDER BY current_stock DESC;