import { Router } from "express";
import pool from "../config/db";

const router = Router();

const SUPPLIER_COLUMNS = `id, name, email, city, contact, "createdAt", "updatedAt"`;

// GET all suppliers
router.get("/", async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT ${SUPPLIER_COLUMNS} FROM "Supplier" ORDER BY "createdAt" DESC, id DESC`
    );

    res.json(result.rows);
  } catch (error) {
    console.error("Fetch suppliers error:", error);
    res.status(500).json({ message: "Failed to fetch suppliers." });
  }
});

// ADD supplier
router.post("/", async (req, res) => {
  try {
    const { name, email, city } = req.body;

    if (
      typeof name !== "string" || !name.trim() ||
      typeof email !== "string" || !email.trim() ||
      typeof city !== "string" || !city.trim()
    ) {
      res.status(400).json({ message: "Name, email and city are required." });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    const existing = await pool.query(
      `SELECT id FROM "Supplier" WHERE LOWER(email) = $1 LIMIT 1`,
      [cleanEmail]
    );

    if (existing.rows.length > 0) {
      res.status(409).json({ message: "A supplier with this email already exists." });
      return;
    }

    const result = await pool.query(
      `
        INSERT INTO "Supplier" (name, email, city, "createdAt", "updatedAt")
        VALUES ($1, $2, $3, NOW(), NOW())
        RETURNING ${SUPPLIER_COLUMNS}
      `,
      [name.trim(), cleanEmail, city.trim()]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error("Create supplier error:", error);
    res.status(500).json({ message: "Failed to create supplier." });
  }
});

// UPDATE supplier
router.put("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { name, email, city } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid supplier ID." });
      return;
    }

    if (
      typeof name !== "string" || !name.trim() ||
      typeof email !== "string" || !email.trim() ||
      typeof city !== "string" || !city.trim()
    ) {
      res.status(400).json({ message: "Name, email and city are required." });
      return;
    }

    const cleanEmail = email.trim().toLowerCase();

    const existing = await pool.query(
      `SELECT id FROM "Supplier" WHERE LOWER(email) = $1 AND id <> $2 LIMIT 1`,
      [cleanEmail, id]
    );

    if (existing.rows.length > 0) {
      res.status(409).json({ message: "Another supplier already uses this email." });
      return;
    }

    const result = await pool.query(
      `
        UPDATE "Supplier"
        SET name = $1, email = $2, city = $3, "updatedAt" = NOW()
        WHERE id = $4
        RETURNING ${SUPPLIER_COLUMNS}
      `,
      [name.trim(), cleanEmail, city.trim(), id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Supplier not found." });
      return;
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error("Update supplier error:", error);
    res.status(500).json({ message: "Failed to update supplier." });
  }
});

// DELETE supplier
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid supplier ID." });
      return;
    }

    const result = await pool.query(
      `DELETE FROM "Supplier" WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ message: "Supplier not found." });
      return;
    }

    res.json({ message: "Supplier deleted successfully." });
  } catch (error: any) {
    console.error("Delete supplier error:", error);

    // 23503 = foreign key violation (the supplier has purchase orders)
    if (error?.code === "23503") {
      res.status(409).json({
        message: "This supplier could not be deleted. It may be linked to a purchase order.",
      });
      return;
    }

    res.status(500).json({ message: "Failed to delete supplier." });
  }
});

export default router;