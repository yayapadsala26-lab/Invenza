-- Supplier comparison by average price and lead time

SELECT
    s.supplier_id,
    s.name AS supplier_name,
    AVG(ps.unit_price) AS average_price,
    AVG(ps.lead_time_days) AS average_lead_time_days,
    COUNT(ps.product_id) AS supplied_products
FROM suppliers s
JOIN product_suppliers ps
    ON ps.supplier_id = s.supplier_id
GROUP BY s.supplier_id, s.name
ORDER BY average_price ASC;