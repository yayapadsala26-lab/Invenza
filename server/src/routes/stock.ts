
import { Router, Request, Response } from "express";
import prisma from "../lib/prisma";

const router = Router();

type MovementType = "IN" | "OUT" | "ADJUST";

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function updateProductTotal(
  tx:any,
  productId: number
) {
  const total = await tx.stockItem.aggregate({
    where: { productId },
    _sum: { quantity: true },
  });

  await tx.product.update({
    where: { id: productId },
    data: { stock: total._sum.quantity ?? 0 },
  });
}

// Get current stock records
router.get("/", async (_req: Request, res: Response) => {
  try {
    const records = await prisma.stockItem.findMany({
      include: { product: true, warehouse: true },
      orderBy: { createdAt: "desc" },
    });

    res.json(
      records.map((item) => ({
        id: item.id,
        productSku: item.product.sku,
        productName: item.product.name,
        warehouseId: item.warehouseId,
        warehouseName: item.warehouse.name,
        quantity: item.quantity,
      }))
    );
  } catch (error) {
    console.error("Get stock error:", error);
    res.status(500).json({ message: "Failed to fetch stock records." });
  }
});

// Get stock movement history
router.get("/movements", async (_req: Request, res: Response) => {
  try {
    const movements = await prisma.stockMovement.findMany({
      include: {
        product: true,
        warehouse: true,
      },
      orderBy: { date: "desc" },
    });

    res.json(
      movements.map((movement) => ({
        id: movement.id,
        productSku: movement.product.sku,
        productName: movement.product.name,
        warehouseId: movement.warehouseId,
        warehouseName: movement.warehouse.name,
        type: movement.type,
        quantity: movement.quantity,
        date: movement.date,
      }))
    );
  } catch (error) {
    console.error("Get stock movements error:", error);
    res.status(500).json({ message: "Failed to fetch movement history." });
  }
});

// Record a stock movement
router.post("/movements", async (req: Request, res: Response) => {
  try {
    const { productSku, warehouseId, type, quantity } = req.body;

    const parsedWarehouseId = Number(warehouseId);
    const parsedQuantity = Number(quantity);

    if (!productSku || typeof productSku !== "string") {
      res.status(400).json({ message: "Please select a valid product." });
      return;
    }

    if (!Number.isInteger(parsedWarehouseId) || parsedWarehouseId <= 0) {
      res.status(400).json({ message: "Please select a valid warehouse." });
      return;
    }

    if (!["IN", "OUT", "ADJUST"].includes(type)) {
      res.status(400).json({ message: "Select a valid movement type." });
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      res.status(400).json({ message: "Quantity must be a whole number of 0 or greater." });
      return;
    }

    if (type !== "ADJUST" && parsedQuantity <= 0) {
      res.status(400).json({ message: "Stock In and Stock Out quantities must be greater than 0." });
      return;
    }

    const product = await prisma.product.findUnique({
      where: { sku: productSku },
    });

    if (!product) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const warehouse = await prisma.warehouse.findUnique({
      where: { id: parsedWarehouseId },
    });

    if (!warehouse) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const movement = await prisma.$transaction(
      async (tx) => {
        const existing = await tx.stockItem.findUnique({
          where: {
            productId_warehouseId: {
              productId: product.id,
              warehouseId: parsedWarehouseId,
            },
          },
        });

        let movementQuantity = parsedQuantity;

        if (type === "IN") {
          await tx.stockItem.upsert({
            where: {
              productId_warehouseId: {
                productId: product.id,
                warehouseId: parsedWarehouseId,
              },
            },
            create: {
              productId: product.id,
              warehouseId: parsedWarehouseId,
              quantity: parsedQuantity,
            },
            update: {
              quantity: { increment: parsedQuantity },
            },
          });
        }

        if (type === "OUT") {
          if (!existing || existing.quantity < parsedQuantity) {
            throw new Error("Not enough stock available in this warehouse.");
          }

          const result = await tx.stockItem.updateMany({
            where: {
              id: existing.id,
              quantity: { gte: parsedQuantity },
            },
            data: {
              quantity: { decrement: parsedQuantity },
            },
          });

          if (result.count !== 1) {
            throw new Error("Stock changed before this movement could be saved. Please try again.");
          }
        }

        if (type === "ADJUST") {
          const currentQuantity = existing?.quantity ?? 0;
          movementQuantity = parsedQuantity - currentQuantity;

          if (movementQuantity === 0) {
            throw new Error("The counted quantity is already the same as the current stock.");
          }

          await tx.stockItem.upsert({
            where: {
              productId_warehouseId: {
                productId: product.id,
                warehouseId: parsedWarehouseId,
              },
            },
            create: {
              productId: product.id,
              warehouseId: parsedWarehouseId,
              quantity: parsedQuantity,
            },
            update: {
              quantity: parsedQuantity,
            },
          });
        }

        const createdMovement = await tx.stockMovement.create({
          data: {
            productId: product.id,
            warehouseId: parsedWarehouseId,
            type: type as MovementType,
            quantity: movementQuantity,
          },
          include: {
            product: true,
            warehouse: true,
          },
        });

        await updateProductTotal(tx, product.id);

        return createdMovement;
      },
      { isolationLevel: "Serializable" }
    );

    res.status(201).json({
      id: movement.id,
      productSku: movement.product.sku,
      productName: movement.product.name,
      warehouseId: movement.warehouseId,
      warehouseName: movement.warehouse.name,
      type: movement.type,
      quantity: movement.quantity,
      date: movement.date,
    });
  } catch (error) {
    const message = getErrorMessage(error);
    const status = [
      "Not enough stock available in this warehouse.",
      "Stock changed before this movement could be saved. Please try again.",
      "The counted quantity is already the same as the current stock.",
    ].includes(message)
      ? 400
      : 500;

    console.error("Create stock movement error:", error);
    res.status(status).json({ message });
  }
});

// Keep the old add-stock endpoint working for legacy migration.
// New stock entries are recorded as Stock In movements.
router.post("/", async (req: Request, res: Response) => {
  try {
    const { productSku, warehouseId, quantity } = req.body;
    const parsedWarehouseId = Number(warehouseId);
    const parsedQuantity = Number(quantity);

    if (!productSku || typeof productSku !== "string") {
      res.status(400).json({ message: "Please select a valid product." });
      return;
    }

    if (!Number.isInteger(parsedWarehouseId) || parsedWarehouseId <= 0) {
      res.status(400).json({ message: "Please select a valid warehouse." });
      return;
    }

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      res.status(400).json({ message: "Quantity must be a whole number of 0 or greater." });
      return;
    }

    const product = await prisma.product.findUnique({
      where: { sku: productSku },
    });

    if (!product) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    const warehouse = await prisma.warehouse.findUnique({
      where: { id: parsedWarehouseId },
    });

    if (!warehouse) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.stockItem.upsert({
        where: {
          productId_warehouseId: {
            productId: product.id,
            warehouseId: parsedWarehouseId,
          },
        },
        create: {
          productId: product.id,
          warehouseId: parsedWarehouseId,
          quantity: parsedQuantity,
        },
        update: {
          quantity: { increment: parsedQuantity },
        },
        include: { product: true, warehouse: true },
      });

      if (parsedQuantity > 0) {
        await tx.stockMovement.create({
          data: {
            productId: product.id,
            warehouseId: parsedWarehouseId,
            type: "IN",
            quantity: parsedQuantity,
          },
        });
      }

      await updateProductTotal(tx, product.id);
      return item;
    });

    res.status(201).json({
      id: created.id,
      productSku: created.product.sku,
      productName: created.product.name,
      warehouseId: created.warehouseId,
      warehouseName: created.warehouse.name,
      quantity: created.quantity,
    });
  } catch (error) {
    console.error("Create stock error:", error);
    res.status(500).json({ message: "Failed to create stock record." });
  }
});

// Direct editing is disabled so stock changes cannot bypass movement history.
router.put("/:id", (_req: Request, res: Response) => {
  res.status(405).json({
    message: "Direct stock editing is disabled. Record a Stock In, Stock Out, or Adjustment movement instead.",
  });
});

// Direct deletion is disabled to preserve the stock audit history.
router.delete("/:id", (_req: Request, res: Response) => {
  res.status(405).json({
    message: "Stock records cannot be deleted. Use a Stock Out or Adjustment movement instead.",
  });
});

export default router;
