
-- ============================================================
-- INVENZA INVENTORY MANAGEMENT SYSTEM
-- PostgreSQL database schema
-- Naming convention: lowercase snake_case
--
-- Designed for a fresh, empty database.
-- Do not execute against an existing populated database.
-- ============================================================

BEGIN;

-- 1. CATEGORIES
CREATE TABLE categories (
    category_id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. CUSTOMERS
CREATE TABLE customers (
    customer_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(30),
    city VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. SUPPLIERS
CREATE TABLE suppliers (
    supplier_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    contact_person VARCHAR(150),
    email VARCHAR(255) UNIQUE,
    phone VARCHAR(30),
    city VARCHAR(100),
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. WAREHOUSES
CREATE TABLE warehouses (
    warehouse_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL UNIQUE,
    city VARCHAR(100) NOT NULL,
    address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. PRODUCTS
-- Stock is maintained ONLY in the stock table.
CREATE TABLE products (
    product_id SERIAL PRIMARY KEY,
    sku VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    category_id INTEGER NOT NULL,
    unit_price NUMERIC(12,2) NOT NULL,
    reorder_level INTEGER NOT NULL DEFAULT 10,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_products_category
        FOREIGN KEY (category_id)
        REFERENCES categories(category_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_products_unit_price
        CHECK (unit_price > 0),

    CONSTRAINT chk_products_reorder_level
        CHECK (reorder_level >= 0)
);

-- 6. PRODUCT-SUPPLIER RELATIONSHIP
CREATE TABLE product_suppliers (
    product_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,
    supplier_price NUMERIC(12,2) NOT NULL,
    lead_time_days INTEGER NOT NULL DEFAULT 7,

    PRIMARY KEY (product_id, supplier_id),

    CONSTRAINT fk_product_suppliers_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_product_suppliers_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_product_suppliers_price
        CHECK (supplier_price > 0),

    CONSTRAINT chk_product_suppliers_lead_time
        CHECK (lead_time_days >= 0)
);

-- 7. STOCK
-- One row per product per warehouse.
CREATE TABLE stock (
    product_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (product_id, warehouse_id),

    CONSTRAINT fk_stock_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_stock_warehouse
        FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE CASCADE,

    CONSTRAINT chk_stock_quantity
        CHECK (quantity >= 0)
);

-- 8. STOCK MOVEMENTS
-- IN: positive quantity_change
-- OUT: negative quantity_change
-- ADJUST: positive or negative quantity_change
CREATE TABLE stock_movements (
    movement_id BIGSERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    movement_type VARCHAR(10) NOT NULL,
    quantity_change INTEGER NOT NULL,
    reference VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_stock_movements_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_stock_movements_warehouse
        FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_stock_movements_type
        CHECK (movement_type IN ('IN', 'OUT', 'ADJUST')),

    CONSTRAINT chk_stock_movements_quantity
        CHECK (quantity_change <> 0),

    CONSTRAINT chk_stock_movements_direction
        CHECK (
            (movement_type = 'IN' AND quantity_change > 0)
            OR
            (movement_type = 'OUT' AND quantity_change < 0)
            OR
            movement_type = 'ADJUST'
        )
);

-- 9. PURCHASE ORDERS
CREATE TABLE purchase_orders (
    purchase_order_id SERIAL PRIMARY KEY,
    supplier_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    order_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expected_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    notes TEXT,
    total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT fk_purchase_orders_supplier
        FOREIGN KEY (supplier_id)
        REFERENCES suppliers(supplier_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_purchase_orders_warehouse
        FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_purchase_orders_status
        CHECK (
            status IN ('Pending', 'Approved', 'Received', 'Cancelled')
        ),

    CONSTRAINT chk_purchase_orders_total
        CHECK (total_amount >= 0),

    CONSTRAINT chk_purchase_orders_expected_date
        CHECK (expected_date >= order_date::date)
);

-- 10. PURCHASE ORDER ITEMS
CREATE TABLE purchase_order_items (
    purchase_item_id SERIAL PRIMARY KEY,
    purchase_order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_cost NUMERIC(12,2) NOT NULL,

    CONSTRAINT fk_purchase_items_order
        FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(purchase_order_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_purchase_items_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_purchase_items_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_purchase_items_cost
        CHECK (unit_cost > 0)
);

-- 11. SALES ORDERS
CREATE TABLE sales_orders (
    sales_order_id SERIAL PRIMARY KEY,
    customer_id INTEGER NOT NULL,
    warehouse_id INTEGER NOT NULL,
    order_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'Pending',
    notes TEXT,
    total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,

    CONSTRAINT fk_sales_orders_customer
        FOREIGN KEY (customer_id)
        REFERENCES customers(customer_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_sales_orders_warehouse
        FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_sales_orders_status
        CHECK (
            status IN ('Pending', 'Completed', 'Cancelled')
        ),

    CONSTRAINT chk_sales_orders_total
        CHECK (total_amount >= 0)
);

-- 12. SALES ORDER ITEMS
CREATE TABLE sales_order_items (
    sales_item_id SERIAL PRIMARY KEY,
    sales_order_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price NUMERIC(12,2) NOT NULL,

    CONSTRAINT fk_sales_items_order
        FOREIGN KEY (sales_order_id)
        REFERENCES sales_orders(sales_order_id)
        ON DELETE CASCADE,

    CONSTRAINT fk_sales_items_product
        FOREIGN KEY (product_id)
        REFERENCES products(product_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_sales_items_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_sales_items_price
        CHECK (unit_price > 0)
);

-- 13. INDEXES
CREATE INDEX idx_products_category_id
    ON products(category_id);

CREATE INDEX idx_products_name
    ON products(name);

CREATE INDEX idx_purchase_orders_supplier_id
    ON purchase_orders(supplier_id);

CREATE INDEX idx_purchase_orders_order_date
    ON purchase_orders(order_date);

CREATE INDEX idx_purchase_items_product_id
    ON purchase_order_items(product_id);

CREATE INDEX idx_sales_orders_customer_id
    ON sales_orders(customer_id);

CREATE INDEX idx_sales_orders_warehouse_id
    ON sales_orders(warehouse_id);

CREATE INDEX idx_sales_orders_order_date
    ON sales_orders(order_date);

CREATE INDEX idx_sales_items_product_id
    ON sales_order_items(product_id);

CREATE INDEX idx_stock_warehouse_id
    ON stock(warehouse_id);

CREATE INDEX idx_stock_movements_product_date
    ON stock_movements(product_id, created_at);

CREATE INDEX idx_stock_movements_warehouse_id
    ON stock_movements(warehouse_id);

CREATE INDEX idx_product_suppliers_supplier_id
    ON product_suppliers(supplier_id);

-- 14. LOW STOCK VIEW
CREATE OR REPLACE VIEW v_low_stock AS
SELECT
    p.product_id,
    p.sku,
    p.name AS product_name,
    c.name AS category_name,
    w.warehouse_id,
    w.name AS warehouse_name,
    s.quantity,
    p.reorder_level
FROM stock s
JOIN products p
    ON p.product_id = s.product_id
JOIN categories c
    ON c.category_id = p.category_id
JOIN warehouses w
    ON w.warehouse_id = s.warehouse_id
WHERE s.quantity <= p.reorder_level;

-- 15. STOCK SUMMARY VIEW
CREATE OR REPLACE VIEW v_stock_summary AS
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
JOIN products p
    ON p.product_id = s.product_id
JOIN categories c
    ON c.category_id = p.category_id
JOIN warehouses w
    ON w.warehouse_id = s.warehouse_id;

COMMIT;

-- END OF SCHEMA
