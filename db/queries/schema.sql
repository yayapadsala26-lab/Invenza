
-- ============================================
-- INVENZA - INVENTORY MANAGEMENT SYSTEM
-- Database: PostgreSQL
-- File: db/schema.sql
-- ============================================

-- Drop existing objects in dependency order
DROP VIEW IF EXISTS v_low_stock CASCADE;
DROP VIEW IF EXISTS v_stock_summary CASCADE;

DROP TABLE IF EXISTS stock_movements CASCADE;
DROP TABLE IF EXISTS sales_order_items CASCADE;
DROP TABLE IF EXISTS sales_orders CASCADE;
DROP TABLE IF EXISTS purchase_order_items CASCADE;
DROP TABLE IF EXISTS purchase_orders CASCADE;
DROP TABLE IF EXISTS stock CASCADE;
DROP TABLE IF EXISTS product_suppliers CASCADE;
DROP TABLE IF EXISTS customers CASCADE;
DROP TABLE IF EXISTS warehouses CASCADE;
DROP TABLE IF EXISTS suppliers CASCADE;
DROP TABLE IF EXISTS products CASCADE;
DROP TABLE IF EXISTS categories CASCADE;

-- ============================================
-- 1. CATEGORIES
-- ============================================

CREATE TABLE categories (
    category_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 2. PRODUCTS
-- ============================================

CREATE TABLE products (
    product_id SERIAL PRIMARY KEY,
    sku VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    category_id INTEGER NOT NULL,
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price > 0),
    reorder_level INTEGER NOT NULL DEFAULT 10 CHECK (reorder_level >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_product_category
        FOREIGN KEY (category_id)
        REFERENCES categories(category_id)
        ON DELETE RESTRICT
);

-- ============================================
-- 3. SUPPLIERS
-- ============================================

CREATE TABLE suppliers (
    supplier_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(100),
    email VARCHAR(150) UNIQUE,
    phone VARCHAR(20),
    city VARCHAR(100),
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 4. PRODUCT SUPPLIERS
-- Many-to-many relationship
-- ============================================

CREATE TABLE product_suppliers (
    product_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    supplier_price NUMERIC(10,2) NOT NULL CHECK (supplier_price > 0),
    lead_time_days INTEGER NOT NULL DEFAULT 7 CHECK (lead_time_days >= 0),

    PRIMARY KEY (product_id, supplier_id),

    FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE CASCADE,

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
        ON DELETE CASCADE
);

-- ============================================
-- 5. WAREHOUSES
-- ============================================

CREATE TABLE warehouses (
    warehouse_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    city VARCHAR(100) NOT NULL,
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 6. STOCK
-- Composite primary key
-- ============================================

CREATE TABLE stock (
    product_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (product_id, warehouse_id),

    FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE CASCADE,

    FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE CASCADE
);

-- ============================================
-- 7. CUSTOMERS
-- ============================================

CREATE TABLE customers (
    customer_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE,
    phone VARCHAR(20),
    city VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 8. PURCHASE ORDERS
-- ============================================

CREATE TABLE purchase_orders (
    purchase_order_id SERIAL PRIMARY KEY,
    supplier_id INTEGER NOT NULL,
    order_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'Pending'
        CHECK (status IN ('Pending', 'Approved', 'Received', 'Cancelled')),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0
        CHECK (total_amount >= 0),

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
        ON DELETE RESTRICT
);

-- ============================================
-- 9. PURCHASE ORDER ITEMS
-- ============================================

CREATE TABLE purchase_order_items (
    purchase_item_id SERIAL PRIMARY KEY,
    purchase_order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_cost NUMERIC(10,2) NOT NULL CHECK (unit_cost > 0),

    FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(purchase_order_id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT
);

-- ============================================
-- 10. SALES ORDERS
-- ============================================

CREATE TABLE sales_orders (
    sales_order_id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    order_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(30) NOT NULL DEFAULT 'Completed'
        CHECK (status IN ('Pending', 'Completed', 'Cancelled')),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0
        CHECK (total_amount >= 0),

    FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT
);

-- ============================================
-- 11. SALES ORDER ITEMS
-- ============================================

CREATE TABLE sales_order_items (
    sales_item_id SERIAL PRIMARY KEY,
    sales_order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price > 0),

    FOREIGN KEY (sales_order_id)
        REFERENCES sales_orders(sales_order_id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT
);

-- ============================================
-- 12. STOCK MOVEMENTS
-- ============================================

CREATE TABLE stock_movements (
    movement_id BIGSERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,

    movement_type VARCHAR(20) NOT NULL
        CHECK (movement_type IN ('IN', 'OUT', 'ADJUST')),

    quantity_change INTEGER NOT NULL CHECK (quantity_change <> 0),

    reference VARCHAR(150),
    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_movement_direction CHECK (
        (movement_type = 'IN' AND quantity_change > 0)
        OR
        (movement_type = 'OUT' AND quantity_change < 0)
        OR
        (movement_type = 'ADJUST')
    )
);

-- ============================================
-- 13. INDEXES
-- ============================================

CREATE INDEX idx_products_category
ON products(category_id);

CREATE INDEX idx_products_name
ON products(name);

CREATE INDEX idx_products_sku
ON products(sku);

CREATE INDEX idx_suppliers_name
ON suppliers(name);

CREATE INDEX idx_stock_warehouse
ON stock(warehouse_id);

CREATE INDEX idx_stock_movements_product_date
ON stock_movements(product_id, created_at);

CREATE INDEX idx_stock_movements_warehouse
ON stock_movements(warehouse_id);

CREATE INDEX idx_purchase_orders_date
ON purchase_orders(order_date);

CREATE INDEX idx_sales_orders_date
ON sales_orders(order_date);

CREATE INDEX idx_sales_orders_customer
ON sales_orders(customer_id);

-- ============================================
-- 14. STOCK SUMMARY VIEW
-- ============================================

CREATE VIEW v_stock_summary AS
SELECT
    p.product_id,
    p.sku,
    p.name AS product_name,
    c.name AS category_name,
    w.warehouse_id,
    w.name AS warehouse_name,
    p.unit_price,
    s.quantity,
    (s.quantity * p.unit_price) AS stock_value,
    p.reorder_level,

    CASE
        WHEN s.quantity = 0 THEN 'Out of stock'
        WHEN s.quantity <= p.reorder_level THEN 'Low stock'
        ELSE 'OK'
    END AS stock_status

FROM stock s
INNER JOIN products p
    ON s.product_id = p.product_id
INNER JOIN categories c
    ON p.category_id = c.category_id
INNER JOIN warehouses w
    ON s.warehouse_id = w.warehouse_id;

-- ============================================
-- 15. LOW STOCK VIEW
-- ============================================

CREATE VIEW v_low_stock AS
SELECT
    p.product_id,
    p.sku,
    p.name AS product_name,
    c.name AS category_name,
    w.name AS warehouse_name,
    s.quantity,
    p.reorder_level

FROM stock s
INNER JOIN products p
    ON s.product_id = p.product_id
INNER JOIN categories c
    ON p.category_id = c.category_id
INNER JOIN warehouses w
    ON s.warehouse_id = w.warehouse_id

WHERE s.quantity <= p.reorder_level;

-- ============================================
-- SCHEMA CREATED SUCCESSFULLY
-- ============================================