
-- ============================================================
-- INVENZA DEMONSTRATION DATA
-- Run only after schema.sql on a fresh database.
-- Safe to run more than once: avoids duplicate demo records.
-- ============================================================

-- 1. CATEGORY
INSERT INTO categories (name, description)
VALUES ('Electronics', 'Electronic products and equipment')
ON CONFLICT (name) DO NOTHING;

-- 2. SUPPLIER
INSERT INTO suppliers (
    name, contact_person, email, phone, city, address
)
SELECT
    'Tech World Supplies',
    'Demo Contact',
    'demo-supplier@invenza.example',
    '0000000000',
    'Demo City',
    'Demo supplier address'
WHERE NOT EXISTS (
    SELECT 1
    FROM suppliers
    WHERE email = 'demo-supplier@invenza.example'
);

-- 3. WAREHOUSE
INSERT INTO warehouses (name, city, address)
VALUES (
    'Central Warehouse',
    'Demo City',
    'Central warehouse demo address'
)
ON CONFLICT (name) DO NOTHING;

-- 4. PRODUCT
INSERT INTO products (
    sku,
    name,
    description,
    category_id,
    unit_price,
    reorder_level
)
SELECT
    'INV-001',
    'Laptop',
    'Sample inventory laptop',
    c.category_id,
    55000.00,
    5
FROM categories c
WHERE c.name = 'Electronics'
ON CONFLICT (sku) DO NOTHING;

-- 5. PRODUCT-SUPPLIER RELATIONSHIP
INSERT INTO product_suppliers (
    product_id,
    supplier_id,
    supplier_price,
    lead_time_days
)
SELECT
    p.product_id,
    s.supplier_id,
    51000.00,
    7
FROM products p
CROSS JOIN suppliers s
WHERE p.sku = 'INV-001'
  AND s.email = 'demo-supplier@invenza.example'
ON CONFLICT (product_id, supplier_id) DO NOTHING;

-- 6. OPENING STOCK
WITH inserted_stock AS (
    INSERT INTO stock (
        product_id,
        warehouse_id,
        quantity
    )
    SELECT
        p.product_id,
        w.warehouse_id,
        20
    FROM products p
    CROSS JOIN warehouses w
    WHERE p.sku = 'INV-001'
      AND w.name = 'Central Warehouse'
    ON CONFLICT (product_id, warehouse_id) DO NOTHING
    RETURNING product_id, warehouse_id, quantity
)
INSERT INTO stock_movements (
    product_id,
    warehouse_id,
    movement_type,
    quantity_change,
    reference,
    notes
)
SELECT
    product_id,
    warehouse_id,
    'IN',
    quantity,
    'OPENING',
    'Initial demonstration stock'
FROM inserted_stock;

-- 7. SAMPLE PENDING PURCHASE ORDER
INSERT INTO purchase_orders (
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
    CURRENT_TIMESTAMP,
    CURRENT_DATE + 7,
    'Pending',
    'Invenza demo seed purchase order',
    102000.00
FROM suppliers s
CROSS JOIN warehouses w
WHERE s.email = 'demo-supplier@invenza.example'
  AND w.name = 'Central Warehouse'
  AND NOT EXISTS (
      SELECT 1
      FROM purchase_orders po
      WHERE po.notes = 'Invenza demo seed purchase order'
  );

-- 8. SAMPLE PURCHASE ORDER ITEM
INSERT INTO purchase_order_items (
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
CROSS JOIN products p
WHERE po.notes = 'Invenza demo seed purchase order'
  AND p.sku = 'INV-001'
  AND NOT EXISTS (
      SELECT 1
      FROM purchase_order_items poi
      WHERE poi.purchase_order_id = po.purchase_order_id
        AND poi.product_id = p.product_id
  );

-- ============================================================
-- END OF SEED
-- ============================================================
