// Small helpers shared by the stock and purchase-order routes.
// Every function here expects to run inside the caller's transaction.

export interface Queryable {
  query(
    text: string,
    values?: unknown[]
  ): Promise<{ rows: any[]; rowCount: number | null }>;
}

export type MovementType = "IN" | "OUT" | "ADJUST";

// Keep Product.stock equal to the sum of its warehouse quantities.
export async function syncProductStock(db: Queryable, productId: number) {
  await db.query(
    `
      UPDATE "Product"
      SET stock = (
            SELECT COALESCE(SUM(quantity), 0)::int
            FROM "StockItem"
            WHERE "productId" = $1
          ),
          "updatedAt" = NOW()
      WHERE id = $1
    `,
    [productId]
  );
}

// Add quantity to a product's stock in a warehouse, creating the row if needed.
export async function addStock(
  db: Queryable,
  productId: number,
  warehouseId: number,
  quantity: number
): Promise<{ id: number; quantity: number }> {
  const result = await db.query(
    `
      INSERT INTO "StockItem"
        ("productId", "warehouseId", quantity, "createdAt", "updatedAt")
      VALUES ($1, $2, $3, NOW(), NOW())
      ON CONFLICT ("productId", "warehouseId")
      DO UPDATE SET
        quantity = "StockItem".quantity + EXCLUDED.quantity,
        "updatedAt" = NOW()
      RETURNING id, quantity
    `,
    [productId, warehouseId, quantity]
  );

  return result.rows[0];
}

// Write one row to the stock movement history.
export async function recordMovement(
  db: Queryable,
  productId: number,
  warehouseId: number,
  type: MovementType,
  quantity: number
): Promise<{ id: number; date: Date }> {
  const result = await db.query(
    `
      INSERT INTO "StockMovement"
        ("productId", "warehouseId", type, quantity)
      VALUES ($1, $2, $3::"MovementType", $4)
      RETURNING id, date
    `,
    [productId, warehouseId, type, quantity]
  );

  return result.rows[0];
}