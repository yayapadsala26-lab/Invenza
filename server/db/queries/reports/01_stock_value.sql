-- Stock value per warehouse

SELECT
    w.warehouse_id,
    w.name AS warehouse_name,
    COUNT(DISTINCT s.product_id) AS total_products,
    SUM(s.quantity) AS total_units,
    SUM(s.quantity * p.unit_price) AS total_stock_value
FROM warehouses w
LEFT JOIN stock s
    ON s.warehouse_id = w.warehouse_id
LEFT JOIN products p
    ON p.product_id = s.product_id
GROUP BY w.warehouse_id, w.name
ORDER BY total_stock_value DESC;