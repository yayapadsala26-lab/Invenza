-- Indexes for frequently queried relationships and filters

CREATE INDEX IF NOT EXISTS idx_stock_product
ON stock(product_id);

CREATE INDEX IF NOT EXISTS idx_stock_warehouse
ON stock(warehouse_id);

CREATE INDEX IF NOT EXISTS idx_sales_order_date
ON sales_orders(order_date);

CREATE INDEX IF NOT EXISTS idx_sales_order_status
ON sales_orders(status);

CREATE INDEX IF NOT EXISTS idx_sales_items_product
ON sales_order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_purchase_order_date
ON purchase_orders(order_date);

CREATE INDEX IF NOT EXISTS idx_product_suppliers_product
ON product_suppliers(product_id);