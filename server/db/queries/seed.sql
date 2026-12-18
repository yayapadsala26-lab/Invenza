-- PURCHASE ORDER
INSERT INTO purchase_orders
(
    supplier_id,
    warehouse_id,
    order_date,
    expected_date,
    status,
    notes,
    total_amount
)
SELECT
    s.supplier_id,
    w.warehouse_id,
    CURRENT_TIMESTAMP - INTERVAL '15 days',
    CURRENT_DATE - INTERVAL '5 days',
    'Received',
    'Initial sample purchase order',
    102000.00
FROM suppliers s
CROSS JOIN warehouses w
WHERE s.name = 'Tech World Supplies'
  AND w.name = 'Central Warehouse';

INSERT INTO purchase_order_items
(
    purchase_order_id,
    product_id,
    quantity,
    unit_cost
)
SELECT
    po.purchase_order_id,
    p.product_id,
    2,
    51000.00
FROM purchase_orders po
JOIN suppliers s
    ON s.supplier_id = po.supplier_id
JOIN products p
    ON p.sku = 'INV-001'
WHERE s.name = 'Tech World Supplies'
ORDER BY po.purchase_order_id DESC
LIMIT 1;