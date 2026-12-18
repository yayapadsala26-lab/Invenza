
-- ============================================================
-- INVENZA SAMPLE DATA
-- Run after schema.sql on a fresh database.
-- Run this seed script only once.
-- ============================================================

BEGIN;

-- CATEGORIES
INSERT INTO categories (name, description) VALUES
('Electronics', 'Electronic equipment and devices'),
('Furniture', 'Office and commercial furniture'),
('Accessories', 'Computer and electronic accessories'),
('Stationery', 'Office stationery and supplies'),
('Appliances', 'Electrical appliances'),
('Networking', 'Networking equipment');

-- CUSTOMERS
INSERT INTO customers (name, email, phone, city) VALUES
('Rahul Sharma', 'rahul@example.com', '9876500001', 'Surat'),
('Priya Patel', 'priya@example.com', '9876500002', 'Ahmedabad'),
('Amit Shah', 'amit@example.com', '9876500003', 'Vadodara');

-- SUPPLIERS
INSERT INTO suppliers
(name, contact_person, email, phone, city, address)
VALUES
('Tech World Supplies', 'Raj Mehta', 'tech@example.com',
 '9876510001', 'Surat', 'Ring Road, Surat'),
('Office Furniture Hub', 'Neha Shah', 'furniture@example.com',
 '9876510002', 'Ahmedabad', 'CG Road, Ahmedabad'),
('Digital Accessories Co', 'Karan Patel', 'digital@example.com',
 '9876510003', 'Vadodara', 'Alkapuri, Vadodara');

-- WAREHOUSES
INSERT INTO warehouses (name, city, address) VALUES
('Central Warehouse', 'Surat', 'Udhna, Surat'),
('Western Warehouse', 'Ahmedabad', 'SG Highway, Ahmedabad'),
('Northern Warehouse', 'Vadodara', 'Industrial Area, Vadodara');

-- PRODUCTS
INSERT INTO products
(sku, name, description, category_id, unit_price, reorder_level)
SELECT
    v.sku,
    v.name,
    v.description,
    c.category_id,
    v.unit_price,
    v.reorder_level
FROM (
    VALUES
    ('INV-001', 'Laptop', 'Business laptop',
     'Electronics', 55000.00::NUMERIC, 5),
    ('INV-002', 'Office Chair', 'Ergonomic office chair',
     'Furniture', 8500.00::NUMERIC, 5),
    ('INV-003', 'Wireless Mouse', 'Wireless optical mouse',
     'Accessories', 750.00::NUMERIC, 10),
    ('INV-004', 'Keyboard', 'USB keyboard',
     'Accessories', 1200.00::NUMERIC, 10),
    ('INV-005', 'Printer', 'Office laser printer',
     'Electronics', 14500.00::NUMERIC, 3),
    ('INV-006', 'Office Desk', 'Wooden office desk',
     'Furniture', 12000.00::NUMERIC, 3),
    ('INV-007', 'Notebook Pack', 'Pack of notebooks',
     'Stationery', 250.00::NUMERIC, 15),
    ('INV-008', 'WiFi Router', 'Dual band router',
     'Networking', 2800.00::NUMERIC, 5)
) AS v(sku, name, description, category_name, unit_price, reorder_level)
JOIN categories c ON c.name = v.category_name;

-- PRODUCT-SUPPLIER RELATIONSHIPS
INSERT INTO product_suppliers
(product_id, supplier_id, supplier_price, lead_time_days)
SELECT p.product_id, s.supplier_id, v.supplier_price, v.lead_time_days
FROM (
    VALUES
    ('INV-001', 'Tech World Supplies', 51000.00::NUMERIC, 5),
    ('INV-002', 'Office Furniture Hub', 7800.00::NUMERIC, 7),
    ('INV-003', 'Digital Accessories Co', 500.00::NUMERIC, 3),
    ('INV-004', 'Digital Accessories Co', 850.00::NUMERIC, 3),
    ('INV-005', 'Tech World Supplies', 13000.00::NUMERIC, 6),
    ('INV-006', 'Office Furniture Hub', 10500.00::NUMERIC, 7),
    ('INV-007', 'Office Furniture Hub', 180.00::NUMERIC, 4),
    ('INV-008', 'Tech World Supplies', 2300.00::NUMERIC, 5)
) AS v(sku, supplier_name, supplier_price, lead_time_days)
JOIN products p ON p.sku = v.sku
JOIN suppliers s ON s.name = v.supplier_name;

-- STOCK
INSERT INTO stock (product_id, warehouse_id, quantity)
SELECT p.product_id, w.warehouse_id, v.quantity
FROM (
    VALUES
    ('INV-001', 'Central Warehouse', 27),
    ('INV-001', 'Western Warehouse', 34),
    ('INV-002', 'Central Warehouse', 12),
    ('INV-003', 'Central Warehouse', 40),
    ('INV-003', 'Western Warehouse', 8),
    ('INV-004', 'Central Warehouse', 20),
    ('INV-005', 'Western Warehouse', 4),
    ('INV-006', 'Northern Warehouse', 7),
    ('INV-007', 'Central Warehouse', 50),
    ('INV-008', 'Northern Warehouse', 15)
) AS v(sku, warehouse_name, quantity)
JOIN products p ON p.sku = v.sku
JOIN warehouses w ON w.name = v.warehouse_name;

-- INITIAL STOCK MOVEMENTS
INSERT INTO stock_movements
(product_id, warehouse_id, movement_type, quantity_change, reference, notes)
SELECT
    p.product_id,
    w.warehouse_id,
    'IN',
    s.quantity,
    'INITIAL-STOCK',
    'Initial stock entry'
FROM stock s
JOIN products p ON p.product_id = s.product_id
JOIN warehouses w ON w.warehouse_id = s.warehouse_id;

-- PURCHASE ORDER
INSERT INTO purchase_orders
(supplier_id, order_date, status, total_amount)
SELECT supplier_id, CURRENT_TIMESTAMP - INTERVAL '15 days',
       'Received', 102000.00
FROM suppliers
WHERE name = 'Tech World Supplies';

INSERT INTO purchase_order_items
(purchase_order_id, product_id, quantity, unit_cost)
SELECT po.purchase_order_id, p.product_id, 2, 51000.00
FROM purchase_orders po
JOIN suppliers s ON s.supplier_id = po.supplier_id
JOIN products p ON p.sku = 'INV-001'
WHERE s.name = 'Tech World Supplies'
ORDER BY po.purchase_order_id DESC
LIMIT 1;

-- SALES ORDER
INSERT INTO sales_orders
(customer_id, warehouse_id, order_date, status, total_amount)
SELECT c.customer_id, w.warehouse_id,
       CURRENT_TIMESTAMP - INTERVAL '5 days',
       'Completed', 110000.00
FROM customers c
CROSS JOIN warehouses w
WHERE c.email = 'rahul@example.com'
  AND w.name = 'Central Warehouse';

INSERT INTO sales_order_items
(sales_order_id, product_id, quantity, unit_price)
SELECT so.sales_order_id, p.product_id, 2, 55000.00
FROM sales_orders so
JOIN customers c ON c.customer_id = so.customer_id
JOIN products p ON p.sku = 'INV-001'
WHERE c.email = 'rahul@example.com'
ORDER BY so.sales_order_id DESC
LIMIT 1;

COMMIT;

-- ============================================================
-- END OF SAMPLE DATA
-- ============================================================
