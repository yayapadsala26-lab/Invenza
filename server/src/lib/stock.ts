
import type { PoolClient } from "pg";

export type Queryable = Pick<PoolClient, "query">;
export type MovementType = "IN" | "OUT" | "ADJUST";

function validateIds(productId: number, warehouseId: number) {
  if (!Number.isInteger(productId) || productId <= 0) {
    throw new Error("Invalid product ID.");
  }

  if (!Number.isInteger(warehouseId) || warehouseId <= 0) {
    throw new Error("Invalid warehouse ID.");
  }
}

function validateDelta(delta: number) {
  if (!Number.isInteger(delta) || delta === 0) {
    throw new Error("Stock change must be a non-zero whole number.");
  }
}

function validateMovement(
  type: MovementType,
  quantityChange: number
) {
  if (!["IN", "OUT", "ADJUST"].includes(type)) {
    throw new Error("Invalid movement type.");
  }

  validateDelta(quantityChange);

  if (type === "IN" && quantityChange < 0) {
    throw new Error("IN movements must have a positive quantity.");
  }

  if (type === "OUT" && quantityChange > 0) {
    throw new Error("OUT movements must have a negative quantity.");
  }
}

/**
 * Locks the product row before changing stock.
 * This also serializes stock changes when a stock row
 * does not exist yet.
 */
async function lockProduct(
  db: Queryable,
  productId: number
) {
  const result = await db.query(
    `SELECT product_id
     FROM products
     WHERE product_id = $1
     FOR UPDATE`,
    [productId]
  );

  if (result.rowCount === 0) {
    throw new Error("Product not found.");
  }
}

/**
 * Adds stock without recording a movement.
 * Use changeStock() when a movement must also be recorded.
 */
export async function addStock(
  db: Queryable,
  productId: number,
  warehouseId: number,
  quantity: number
) {
  validateIds(productId, warehouseId);

  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("Quantity must be a positive whole number.");
  }

  await lockProduct(db, productId);

  const result = await db.query(
    `INSERT INTO stock (
       product_id,
       warehouse_id,
       quantity,
       updated_at
     )
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET
       quantity = stock.quantity + EXCLUDED.quantity,
       updated_at = NOW()
     RETURNING product_id, warehouse_id, quantity`,
    [productId, warehouseId, quantity]
  );

  return result.rows[0];
}

/**
 * Inserts a stock movement.
 * The caller is responsible for using a transaction.
 */
export async function recordMovement(
  db: Queryable,
  productId: number,
  warehouseId: number,
  type: MovementType,
  quantityChange: number,
  reference: string | null = null,
  notes: string | null = null
) {
  validateIds(productId, warehouseId);
  validateMovement(type, quantityChange);

  const result = await db.query(
    `INSERT INTO stock_movements (
       product_id,
       warehouse_id,
       movement_type,
       quantity_change,
       reference,
       notes
     )
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING
       movement_id AS id,
       created_at AS date`,
    [
      productId,
      warehouseId,
      type,
      quantityChange,
      reference,
      notes,
    ]
  );

  return result.rows[0];
}

/**
 * Changes stock and records the corresponding movement.
 * Must be called inside an existing database transaction.
 */
export async function changeStock(
  db: Queryable,
  productId: number,
  warehouseId: number,
  delta: number,
  type: MovementType,
  reference: string | null = null,
  notes: string | null = null
): Promise<number> {
  validateIds(productId, warehouseId);
  validateMovement(type, delta);

  // Serialize changes for this product, including when
  // its stock row has not yet been created.
  await lockProduct(db, productId);

  const current = await db.query(
    `SELECT quantity
     FROM stock
     WHERE product_id = $1
       AND warehouse_id = $2
     FOR UPDATE`,
    [productId, warehouseId]
  );

  const oldQuantity = Number(current.rows[0]?.quantity ?? 0);
  const nextQuantity = oldQuantity + delta;

  if (!Number.isInteger(nextQuantity) || nextQuantity < 0) {
    throw new Error(
      `Insufficient stock. Available quantity: ${oldQuantity}.`
    );
  }

  const warehouse = await db.query(
    `SELECT warehouse_id
     FROM warehouses
     WHERE warehouse_id = $1`,
    [warehouseId]
  );

  if (warehouse.rowCount === 0) {
    throw new Error("Warehouse not found.");
  }

  await db.query(
    `INSERT INTO stock (
       product_id,
       warehouse_id,
       quantity,
       updated_at
     )
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET
       quantity = EXCLUDED.quantity,
       updated_at = NOW()`,
    [productId, warehouseId, nextQuantity]
  );

  await recordMovement(
    db,
    productId,
    warehouseId,
    type,
    delta,
    reference,
    notes
  );

  return nextQuantity;
}
