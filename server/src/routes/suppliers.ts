
import { Router } from "express";
import prisma from "../lib/prisma";

const router = Router();

// GET all suppliers
router.get("/", async (_req, res) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      orderBy: { createdAt: "desc" }
    });

    res.json(suppliers);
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

    const existing = await prisma.supplier.findFirst({
      where: { email: { equals: cleanEmail, mode: "insensitive" } }
    });

    if (existing) {
      res.status(409).json({ message: "A supplier with this email already exists." });
      return;
    }

    const supplier = await prisma.supplier.create({
      data: {
        name: name.trim(),
        email: cleanEmail,
        city: city.trim()
      }
    });

    res.status(201).json(supplier);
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

    const existing = await prisma.supplier.findFirst({
      where: {
        email: { equals: cleanEmail, mode: "insensitive" },
        NOT: { id }
      }
    });

    if (existing) {
      res.status(409).json({ message: "Another supplier already uses this email." });
      return;
    }

    const supplier = await prisma.supplier.update({
      where: { id },
      data: {
        name: name.trim(),
        email: cleanEmail,
        city: city.trim()
      }
    });

    res.json(supplier);
  } catch (error) {
    console.error("Update supplier error:", error);
    res.status(500).json({ message: "Failed to update supplier. Check that it exists." });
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

    await prisma.supplier.delete({ where: { id } });

    res.json({ message: "Supplier deleted successfully." });
  } catch (error) {
    console.error("Delete supplier error:", error);
    res.status(409).json({
      message: "This supplier could not be deleted. It may be linked to a purchase order."
    });
  }
});

export default router;
