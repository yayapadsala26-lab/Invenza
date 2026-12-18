-- ============================================================
-- INVENZA DATABASE MIGRATION 001
-- Align purchase and sales orders with the backend.
-- Safe to run against an existing database.
-- ============================================================

BEGIN;

-- Purchase order fields
ALTER TABLE purchase_orders
ADD COLUMN IF NOT EXISTS warehouse_id INTEGER;

ALTER TABLE purchase_orders
ADD COLUMN IF NOT EXISTS expected_date DATE;

ALTER TABLE purchase_orders
ADD COLUMN IF NOT EXISTS notes TEXT;

-- Sales order notes
ALTER TABLE sales_orders
ADD COLUMN IF NOT EXISTS notes TEXT;

-- Add warehouse relationship if it does not already exist.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_purchase_orders_warehouse'
    ) THEN
        ALTER TABLE purchase_orders
        ADD CONSTRAINT fk_purchase_orders_warehouse
        FOREIGN KEY (warehouse_id)
        REFERENCES warehouses(warehouse_id)
        ON DELETE RESTRICT;
    END IF;
END $$;

-- Add an index for purchase order warehouse lookups.
CREATE INDEX IF NOT EXISTS idx_purchase_orders_warehouse_id
ON purchase_orders(warehouse_id);

COMMIT;