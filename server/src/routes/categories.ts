
import { Router, Request, Response } from "express";
import pool from "../config/db";
import { getDatabaseError } from "../lib/error";

const router = Router();

interface CategoryBody {
  name?: unknown;
  description?: unknown;
}

function getOptionalDescription(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

// GET all categories
router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        c.category_id AS id,
        c.name,
        c.description,
        COUNT(p.product_id)::int AS "productCount"
      FROM categories c
      LEFT JOIN products p
        ON p.category_id = c.category_id
      GROUP BY c.category_id, c.name, c.description
      ORDER BY c.name ASC
    `);

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error: unknown) {
    console.error("Get categories error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load categories.",
    });
  }
});

// CREATE category
router.post("/", async (req: Request, res: Response) => {
  const body = req.body as CategoryBody;

  if (typeof body.name !== "string" || !body.name.trim()) {
    return res.status(400).json({
      success: false,
      message: "Category name is required.",
    });
  }

  try {
    const result = await pool.query(
      `
        INSERT INTO categories (name, description)
        VALUES ($1, $2)
        RETURNING
          category_id AS id,
          name,
          description
      `,
      [
        body.name.trim(),
        getOptionalDescription(body.description),
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Category created successfully.",
      data: result.rows[0],
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }

    console.error("Create category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create category.",
    });
  }
});

// UPDATE category
router.put("/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const body = req.body as CategoryBody;

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid category ID.",
    });
  }

  if (typeof body.name !== "string" || !body.name.trim()) {
    return res.status(400).json({
      success: false,
      message: "Category name is required.",
    });
  }

  try {
    const result = await pool.query(
      `
        UPDATE categories
        SET
          name = $1,
          description = $2
        WHERE category_id = $3
        RETURNING
          category_id AS id,
          name,
          description
      `,
      [
        body.name.trim(),
        getOptionalDescription(body.description),
        id,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    return res.json({
      success: true,
      message: "Category updated successfully.",
      data: result.rows[0],
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    if (databaseError?.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "A category with this name already exists.",
      });
    }

    console.error("Update category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update category.",
    });
  }
});

// DELETE category
router.delete("/:id", async (req: Request, res: Response) => {
  const id = Number(req.params.id);

  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid category ID.",
    });
  }

  try {
    const result = await pool.query(
      `
        DELETE FROM categories
        WHERE category_id = $1
        RETURNING category_id
      `,
      [id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Category not found.",
      });
    }

    return res.json({
      success: true,
      message: "Category deleted successfully.",
    });
  } catch (error: unknown) {
    const databaseError = getDatabaseError(error);

    if (databaseError?.code === "23503") {
      return res.status(409).json({
        success: false,
        message: "This category is assigned to products and cannot be deleted.",
      });
    }

    console.error("Delete category error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete category.",
    });
  }
});

export default router;
