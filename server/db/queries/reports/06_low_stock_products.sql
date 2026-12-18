-- Products below reorder level with cheapest supplier

WITH current_stock AS (
    SELECT
        p.product_id,
        p.name,
        p.sku,
        p.reorder_level,
        COALESCE(SUM(st.quantity), 0) AS available_quantity
    FROM products p
    LEFT JOIN stock st
        ON st.product_id = p.product_id
    GROUP BY
        p.product_id,
        p.name,
        p.sku,
        p.reorder_level
),
cheapest_supplier AS (
    SELECT *,
        ROW_NUMBER() OVER (
            PARTITION BY product_id
            ORDER BY unit_price ASC
        ) AS supplier_rank
    FROM product_suppliers
)
SELECT
    cs.product_id,
    cs.name,
    cs.sku,
    cs.available_quantity,
    cs.reorder_level,
    s.name AS cheapest_supplier,
    cps.unit_price
FROM current_stock cs
LEFT JOIN cheapest_supplier cps
    ON cps.product_id = cs.product_id
   AND cps.supplier_rank = 1
LEFT JOIN suppliers s
    ON s.supplier_id = cps.supplier_id
WHERE cs.available_quantity < cs.reorder_level
ORDER BY cs.available_quantity ASC;