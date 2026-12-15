
-- ============================================
-- INVENZA - INVENTORY MANAGEMENT SYSTEM
-- Database: PostgreSQL
-- File: db/seed.sql
-- ============================================

-- ============================================
-- 1. CATEGORIES
-- ============================================

INSERT INTO categories (name, description) VALUES
('Electronics', 'Electronic devices and accessories'),
('Furniture', 'Office and home furniture'),
('Clothing', 'Fashion and clothing products'),
('Food and Beverages', 'Food and drink products'),
('Home Appliances', 'Household appliances'),
('Sports', 'Sports and fitness equipment'),
('Books', 'Books and educational materials'),
('Beauty', 'Beauty and personal care'),
('Stationery', 'Office and school supplies'),
('Accessories', 'General accessories');

-- ============================================
-- 2. PRODUCTS
-- 50 PRODUCTS
-- ============================================

INSERT INTO products
(sku, name, description, category_id, unit_price, reorder_level)
SELECT
    'INV-' || LPAD(n::TEXT, 3, '0'),
    product_name,
    'Inventory product: ' || product_name,
    category_id,
    price,
    reorder_level
FROM (
    VALUES
    (1, 'Laptop', 1, 55000, 5),
    (2, 'Desktop Computer', 1, 42000, 5),
    (3, 'Wireless Mouse', 1, 650, 15),
    (4, 'Keyboard', 1, 1200, 15),
    (5, 'Monitor', 1, 12500, 5),
    (6, 'Printer', 1, 8500, 5),
    (7, 'Headphones', 1, 1800, 10),
    (8, 'USB Drive', 1, 500, 20),
    (9, 'Webcam', 1, 2200, 10),
    (10, 'Router', 1, 3000, 8),

    (11, 'Office Chair', 2, 6500, 5),
    (12, 'Office Desk', 2, 12000, 4),
    (13, 'Bookshelf', 2, 4500, 5),
    (14, 'Sofa', 2, 25000, 3),
    (15, 'Dining Table', 2, 18000, 3),

    (16, 'Cotton Shirt', 3, 850, 10),
    (17, 'Jeans', 3, 1500, 10),
    (18, 'Jacket', 3, 2800, 5),
    (19, 'T-Shirt', 3, 550, 15),
    (20, 'Formal Trousers', 3, 1300, 8),

    (21, 'Rice Bag', 4, 1200, 20),
    (22, 'Cooking Oil', 4, 180, 20),
    (23, 'Tea Pack', 4, 250, 15),
    (24, 'Coffee Pack', 4, 350, 15),
    (25, 'Sugar Bag', 4, 200, 20),

    (26, 'Refrigerator', 5, 32000, 3),
    (27, 'Washing Machine', 5, 28000, 3),
    (28, 'Microwave Oven', 5, 9500, 4),
    (29, 'Mixer Grinder', 5, 3500, 5),
    (30, 'Electric Kettle', 5, 1200, 8),

    (31, 'Cricket Bat', 6, 2500, 5),
    (32, 'Football', 6, 900, 10),
    (33, 'Badminton Racket', 6, 1500, 8),
    (34, 'Yoga Mat', 6, 700, 10),
    (35, 'Dumbbells', 6, 1800, 5),

    (36, 'Programming Book', 7, 650, 5),
    (37, 'English Dictionary', 7, 450, 5),
    (38, 'Mathematics Book', 7, 500, 5),
    (39, 'Science Guide', 7, 550, 5),
    (40, 'Story Book', 7, 300, 10),

    (41, 'Face Wash', 8, 250, 10),
    (42, 'Shampoo', 8, 350, 10),
    (43, 'Body Lotion', 8, 400, 8),
    (44, 'Sunscreen', 8, 500, 8),

    (45, 'Notebook', 9, 80, 30),
    (46, 'Pen Pack', 9, 120, 30),
    (47, 'Office Files', 9, 150, 20),

    (48, 'Wrist Watch', 10, 2200, 5),
    (49, 'Backpack', 10, 1800, 5),
    (50, 'Water Bottle', 10, 350, 15)
) AS product_data(n, product_name, category_id, price, reorder_level);

-- ============================================
-- 3. SUPPLIERS
-- ============================================

INSERT INTO suppliers
(name, contact_person, email, phone, city, address)
VALUES
('Tech World', 'Amit Shah', 'techworld@example.com', '9876500001', 'Ahmedabad', 'CG Road'),
('Global Traders', 'Rahul Patel', 'global@example.com', '9876500002', 'Surat', 'Ring Road'),
('Prime Suppliers', 'Neha Mehta', 'prime@example.com', '9876500003', 'Mumbai', 'Andheri'),
('City Wholesale', 'Karan Desai', 'city@example.com', '9876500004', 'Vadodara', 'Alkapuri'),
('Smart Distributors', 'Riya Shah', 'smart@example.com', '9876500005', 'Ahmedabad', 'Navrangpura'),
('National Supplies', 'Jay Patel', 'national@example.com', '9876500006', 'Rajkot', 'Kalawad Road'),
('Fresh Products Ltd', 'Priya Joshi', 'fresh@example.com', '9876500007', 'Pune', 'Market Yard'),
('Modern Enterprises', 'Arjun Rao', 'modern@example.com', '9876500008', 'Delhi', 'Karol Bagh'),
('Reliable Traders', 'Mihir Shah', 'reliable@example.com', '9876500009', 'Jaipur', 'MI Road'),
('Universal Distributors', 'Ananya Patel', 'universal@example.com', '9876500010', 'Bengaluru', 'MG Road');

-- ============================================
-- 4. PRODUCT SUPPLIERS
-- ============================================

INSERT INTO product_suppliers
(product_id, supplier_id, supplier_price, lead_time_days)
SELECT
    p.product_id,
    s.supplier_id,
    ROUND((p.unit_price * (0.65 + (s.supplier_id * 0.01)))::NUMERIC, 2),
    3 + ((p.product_id + s.supplier_id) % 12)
FROM products p
JOIN suppliers s
    ON s.supplier_id = ((p.product_id + s.supplier_id - 1) % 10) + 1
WHERE s.supplier_id IN (
    ((p.product_id - 1) % 10) + 1,
    (p.product_id % 10) + 1
);

-- ============================================
-- 5. WAREHOUSES
-- ============================================

INSERT INTO warehouses (name, city, address)
VALUES
('Central Warehouse', 'Ahmedabad', 'Naroda Industrial Area'),
('Western Warehouse', 'Surat', 'Udhna Industrial Area'),
('Northern Warehouse', 'Vadodara', 'Makarpura Industrial Area');

-- ============================================
-- 6. STOCK
-- 50 PRODUCTS x 3 WAREHOUSES
-- ============================================

INSERT INTO stock (product_id, warehouse_id, quantity)
SELECT
    p.product_id,
    w.warehouse_id,
    20 + ((p.product_id * w.warehouse_id * 7) % 180)
FROM products p
CROSS JOIN warehouses w;

-- ============================================
-- 7. CUSTOMERS
-- ============================================

INSERT INTO customers (name, email, phone, city)
SELECT
    'Customer ' || n,
    'customer' || n || '@example.com',
    '900000' || LPAD(n::TEXT, 4, '0'),
    (ARRAY[
        'Ahmedabad',
        'Surat',
        'Mumbai',
        'Vadodara',
        'Pune'
    ])[((n - 1) % 5) + 1]
FROM generate_series(1, 20) AS n;

-- ============================================
-- 8. PURCHASE ORDERS
-- ============================================

INSERT INTO purchase_orders
(supplier_id, order_date, status, total_amount)
SELECT
    ((n - 1) % 10) + 1,
    CURRENT_TIMESTAMP - (n * INTERVAL '5 days'),
    CASE
        WHEN n % 4 = 0 THEN 'Received'
        WHEN n % 4 = 1 THEN 'Pending'
        WHEN n % 4 = 2 THEN 'Approved'
        ELSE 'Received'
    END,
    0
FROM generate_series(1, 20) AS n;

-- ============================================
-- 9. PURCHASE ORDER ITEMS
-- ============================================

INSERT INTO purchase_order_items
(purchase_order_id, product_id, quantity, unit_cost)
SELECT
    po.purchase_order_id,
    p.product_id,
    5 + (po.purchase_order_id % 20),
    ROUND((p.unit_price * 0.70)::NUMERIC, 2)
FROM purchase_orders po
JOIN products p
    ON p.product_id = ((po.purchase_order_id - 1) % 50) + 1;

-- ============================================
-- 10. PURCHASE ORDER TOTALS
-- ============================================

UPDATE purchase_orders po
SET total_amount = (
    SELECT COALESCE(SUM(poi.quantity * poi.unit_cost), 0)
    FROM purchase_order_items poi
    WHERE poi.purchase_order_id = po.purchase_order_id
);

-- ============================================
-- 11. SALES ORDERS
-- ============================================

INSERT INTO sales_orders
(customer_id, warehouse_id, order_date, status, total_amount)
SELECT
    ((n - 1) % 20) + 1,
    ((n - 1) % 3) + 1,
    CURRENT_TIMESTAMP - (n * INTERVAL '4 days'),
    CASE
        WHEN n % 5 = 0 THEN 'Pending'
        WHEN n % 7 = 0 THEN 'Cancelled'
        ELSE 'Completed'
    END,
    0
FROM generate_series(1, 30) AS n;

-- ============================================
-- 12. SALES ORDER ITEMS
-- ============================================

INSERT INTO sales_order_items
(sales_order_id, product_id, quantity, unit_price)
SELECT
    so.sales_order_id,
    p.product_id,
    1 + (so.sales_order_id % 5),
    p.unit_price
FROM sales_orders so
JOIN products p
    ON p.product_id = ((so.sales_order_id * 3 - 1) % 45) + 1;

-- ============================================
-- 13. SALES ORDER TOTALS
-- ============================================

UPDATE sales_orders so
SET total_amount = (
    SELECT COALESCE(SUM(soi.quantity * soi.unit_price), 0)
    FROM sales_order_items soi
    WHERE soi.sales_order_id = so.sales_order_id
);

-- ============================================
-- 14. STOCK MOVEMENTS
-- EXACTLY 500 MOVEMENTS
-- SPREAD OVER SIX MONTHS
-- ============================================

INSERT INTO stock_movements
(
    product_id,
    warehouse_id,
    movement_type,
    quantity_change,
    reference,
    notes,
    created_at
)
SELECT
    ((n - 1) % 50) + 1,
    ((n - 1) % 3) + 1,

    CASE
        WHEN n % 3 = 0 THEN 'IN'
        WHEN n % 3 = 1 THEN 'OUT'
        ELSE 'ADJUST'
    END,

    CASE
        WHEN n % 3 = 1 THEN -(1 + (n % 5))
        ELSE 1 + (n % 10)
    END,

    'MOV-' || LPAD(n::TEXT, 4, '0'),

    CASE
        WHEN n % 3 = 0 THEN 'Stock received from supplier'
        WHEN n % 3 = 1 THEN 'Stock issued for sales'
        ELSE 'Inventory adjustment'
    END,

    CURRENT_TIMESTAMP - (
        (n % 180) * INTERVAL '1 day'
    )

FROM generate_series(1, 500) AS n;

-- ============================================
-- SEED COMPLETED
-- ============================================