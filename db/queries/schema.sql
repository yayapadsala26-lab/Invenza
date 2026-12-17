-- ============================================================
-- INVENZA - Inventory Management System
-- PostgreSQL schema (plain SQL)
--
-- This replaces the old Prisma migrations. Table and column names are
-- unchanged, so a database created by Prisma keeps working as it is.
--
-- Safe to run more than once: it only creates what is missing and never
-- drops or changes existing data.
-- ============================================================

-- ---------- Enums ----------

DO $$ BEGIN
  CREATE TYPE "MovementType" AS ENUM ('IN', 'OUT', 'ADJUST');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseOrderStatus" AS ENUM ('Pending', 'Ordered', 'Received', 'Cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SalesOrderStatus" AS ENUM ('Pending', 'Completed', 'Cancelled');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------- Tables ----------
-- Timestamps are stored as UTC.

CREATE TABLE IF NOT EXISTS "Category" (
  "id"          SERIAL        NOT NULL,
  "name"        TEXT          NOT NULL,
  "description" TEXT,
  "createdAt"   TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Category_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Product" (
  "id"           SERIAL         NOT NULL,
  "sku"          TEXT           NOT NULL,
  "name"         TEXT           NOT NULL,
  "categoryId"   INTEGER,
  "price"        DECIMAL(12,2)  NOT NULL,
  "stock"        INTEGER        NOT NULL DEFAULT 0,
  "reorderLevel" INTEGER        NOT NULL DEFAULT 0,
  "createdAt"    TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Product_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Product_categoryId_fkey" FOREIGN KEY ("categoryId")
    REFERENCES "Category"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Supplier" (
  "id"        SERIAL        NOT NULL,
  "name"      TEXT          NOT NULL,
  "email"     TEXT,
  "city"      TEXT,
  "contact"   TEXT,
  "createdAt" TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Warehouse" (
  "id"        SERIAL        NOT NULL,
  "name"      TEXT          NOT NULL,
  "city"      TEXT,
  "createdAt" TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "StockItem" (
  "id"          SERIAL        NOT NULL,
  "productId"   INTEGER       NOT NULL,
  "warehouseId" INTEGER       NOT NULL,
  "quantity"    INTEGER       NOT NULL DEFAULT 0,
  "createdAt"   TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"   TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockItem_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockItem_warehouseId_fkey" FOREIGN KEY ("warehouseId")
    REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "StockMovement" (
  "id"          SERIAL          NOT NULL,
  "productId"   INTEGER         NOT NULL,
  "warehouseId" INTEGER         NOT NULL,
  "type"        "MovementType"  NOT NULL,
  "quantity"    INTEGER         NOT NULL,
  "date"        TIMESTAMP(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StockMovement_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "StockMovement_warehouseId_fkey" FOREIGN KEY ("warehouseId")
    REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "PurchaseOrder" (
  "id"           SERIAL                 NOT NULL,
  "orderNumber"  TEXT,
  "supplierId"   INTEGER                NOT NULL,
  "warehouseId"  INTEGER                NOT NULL,
  "status"       "PurchaseOrderStatus"  NOT NULL DEFAULT 'Pending',
  "orderDate"    TIMESTAMP(3)           NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expectedDate" TIMESTAMP(3),
  "notes"        TEXT,
  "total"        DECIMAL(12,2)          NOT NULL DEFAULT 0,
  "createdAt"    TIMESTAMP(3)           NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"    TIMESTAMP(3)           NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PurchaseOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId")
    REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PurchaseOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId")
    REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "PurchaseOrderItem" (
  "id"              SERIAL         NOT NULL,
  "purchaseOrderId" INTEGER        NOT NULL,
  "productId"       INTEGER        NOT NULL,
  "quantity"        INTEGER        NOT NULL,
  "unitPrice"       DECIMAL(12,2)  NOT NULL,
  CONSTRAINT "PurchaseOrderItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PurchaseOrderItem_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId")
    REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PurchaseOrderItem_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "SalesOrder" (
  "id"            SERIAL              NOT NULL,
  "orderNumber"   TEXT                NOT NULL,
  "customerName"  TEXT,
  "customerEmail" TEXT,
  "warehouseId"   INTEGER             NOT NULL,
  "status"        "SalesOrderStatus"  NOT NULL DEFAULT 'Pending',
  "orderDate"     TIMESTAMP(3)        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "notes"         TEXT,
  "total"         DECIMAL(12,2)       NOT NULL DEFAULT 0,
  "createdAt"     TIMESTAMP(3)        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3)        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalesOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesOrder_warehouseId_fkey" FOREIGN KEY ("warehouseId")
    REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "SalesOrderItem" (
  "id"           SERIAL         NOT NULL,
  "salesOrderId" INTEGER        NOT NULL,
  "productId"    INTEGER        NOT NULL,
  "quantity"     INTEGER        NOT NULL,
  "unitPrice"    DECIMAL(12,2)  NOT NULL,
  CONSTRAINT "SalesOrderItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SalesOrderItem_salesOrderId_fkey" FOREIGN KEY ("salesOrderId")
    REFERENCES "SalesOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "SalesOrderItem_productId_fkey" FOREIGN KEY ("productId")
    REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- ---------- Unique indexes ----------
-- The API relies on these for ON CONFLICT upserts and duplicate detection.

CREATE UNIQUE INDEX IF NOT EXISTS "Category_name_key"
  ON "Category"("name");

CREATE UNIQUE INDEX IF NOT EXISTS "Product_sku_key"
  ON "Product"("sku");

CREATE UNIQUE INDEX IF NOT EXISTS "StockItem_productId_warehouseId_key"
  ON "StockItem"("productId", "warehouseId");

CREATE UNIQUE INDEX IF NOT EXISTS "PurchaseOrder_orderNumber_key"
  ON "PurchaseOrder"("orderNumber");

CREATE UNIQUE INDEX IF NOT EXISTS "SalesOrder_orderNumber_key"
  ON "SalesOrder"("orderNumber");