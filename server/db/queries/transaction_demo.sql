BEGIN;

UPDATE stock
SET quantity = quantity + 5
WHERE product_id = 1
  AND warehouse_id = 1;

-- Check the temporary result
SELECT *
FROM stock
WHERE product_id = 1
  AND warehouse_id = 1;

-- Undo the transaction
ROLLBACK;

-- Verify the original quantity is restored
SELECT *
FROM stock
WHERE product_id = 1
  AND warehouse_id = 1;