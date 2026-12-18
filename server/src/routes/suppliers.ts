
import { Router, Request, Response } from "express";
import pool from "../config/db";
import { getDatabaseError } from "../lib/error";

const router = Router();

interface SupplierBody {
  name?: unknown;
  email?: unknown;
  city?: unknown;
  contact?: unknown;
  phone?: unknown;
  contactPerson?: unknown;
  address?: unknown;
}

interface SupplierRow {
  id: number;
  name: string;
  email: string | null;
  city: string | null;
  contact: string | null;
  contactPerson: string | null;
  address: string | null;
  createdAt: string;
}

const SUPPLIER_COLUMNS = `
  supplier_id AS id,
  name,
  email,
  city,
  phone AS contact,
  contact_person AS "contactPerson",
  address,
  created_at AS "createdAt"
`;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

function getSupplierPhone(body: SupplierBody): string | null {
  return optionalText(body.phone) ?? optionalText(body.contact);
}

// GET all suppliers
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query<SupplierRow>(`
      SELECT ${SUPPLIER_COLUMNS}
      FROM suppliers
      ORDER BY created_at DESC, supplier_id DESC
    `);

    return res.json(result.rows);
  } catch (error: unknown) {
    console.error("Fetch suppliers error:", error);

    return res.status(500).json({
      message: "Failed to fetch suppliers.",
    });
  }
});

// CREATE supplier
router.post("/", async (req: Request, res: Response) => {
  const body = req.body as SupplierBody;

  if (!isNonEmptyString(body.name)) {
    return res.status(400).json({
      message: "Supplier name is required.",
    });
  }

  const email = optionalText(body.email)?.toLowerCase() ?? null;

  try {
    const result = await pool.query<SupplierRow>(
      `
        INSERT INTO suppliers (
          name,
          email,
          city,
          phone,
          contact_person,
          address
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING ${SUPPLIER_COLUMNS}
      `,
      [
        body.name.trim(),
        email,
        optionalText(body.city),
        getSupplierPhone(body),
        optionalText(body.contactPerson),
        optionalText(body.address),
      ]
    );

    return res.status(201).json(result.rows[0]);
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Create supplier error:", error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        message: "Supplier email already exists.",
      });
    }

    return res.status(500).json({
      message: "Failed to create supplier.",
    });
  }
});

// UPDATE supplier
router.put("/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const body = req.body as SupplierBody;

  if (!Number.isInteger(id) || id <= 0 || !isNonEmptyString(body.name)) {
    return res.status(400).json({
      message: "Invalid supplier details.",
    });
  }

  const email = optionalText(body.email)?.toLowerCase() ?? null;

  try {
    const result = await pool.query<SupplierRow>(
      `
        UPDATE suppliers
        SET
          name = $1,
          email = $2,
          city = $3,
          phone = $4,
          contact_person = $5,
          address = $6
        WHERE supplier_id = $7
        RETURNING ${SUPPLIER_COLUMNS}
      `,
      [
        body.name.trim(),
        email,
        optionalText(body.city),
        getSupplierPhone(body),
        optionalText(body.contactPerson),
        optionalText(body.address),
        id,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Supplier not found.",
      });
    }

    return res.json(result.rows[0]);
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Update supplier error:", error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        message: "Supplier email already exists.",
      });
    }

    return res.status(500).json({
      message: "Failed to update supplier.",
    });
  }
});

// DELETE supplier
router.delete("/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      message: "Invalid supplier ID.",
    });
  }

  try {
    const result = await pool.query(
      `
        DELETE FROM suppliers
        WHERE supplier_id = $1
        RETURNING supplier_id
      `,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Supplier not found.",
      });
    }

    return res.json({
      message: "Supplier deleted successfully.",
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    console.error("Delete supplier error:", error);

    if (databaseError?.code === "23503") {
      return res.status(409).json({
        message: "Supplier is linked to purchase orders or products and cannot be deleted.",
      });
    }

    return res.status(500).json({
      message: "Failed to delete supplier.",
    });
  }
});

export default router;
