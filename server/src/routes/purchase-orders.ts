
import { Router, Request, Response } from "express";
import prisma from "../lib/prisma";

const router = Router();

const validStatuses = ["Pending", "Ordered", "Received", "Cancelled"];

// Add received stock and record its movement in the same transaction.
async function receiveStock(
  tx: any,
  productId: number,
  warehouseId: number,
  quantity: number
) {
  await tx.stockItem.upsert({
    where: {
      productId_warehouseId: {
        productId,
        warehouseId,
      },
    },
    create: {
      productId,
      warehouseId,
      quantity,
    },
    update: {
      quantity: {
        increment: quantity,
      },
    },
  });

  await tx.stockMovement.create({
    data: {
      productId,
      warehouseId,
      type: "IN",
      quantity,
    },
  });

  const stockTotal = await tx.stockItem.aggregate({
    where: { productId },
    _sum: { quantity: true },
  });

  await tx.product.update({
    where: { id: productId },
    data: {
      stock: stockTotal._sum.quantity ?? 0,
    },
  });
}

// GET all purchase orders
router.get("/", async (_req: Request, res: Response) => {
  try {
    const orders = await prisma.purchaseOrder.findMany({
      include: {
        supplier: true,
        warehouse: true,
        items: {
          include: { product: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const formattedOrders = orders.map((order) => {
      const item = order.items[0];

      return {
        id: order.id,
        orderNumber: order.orderNumber,
        supplierId: order.supplierId,
        supplier: order.supplier.name,
        supplierName: order.supplier.name,
        warehouseId: order.warehouseId,
        warehouseName: order.warehouse.name,
        status: order.status,
        orderDate: order.orderDate.toISOString().slice(0, 10),
        expectedDate: order.expectedDate
          ? order.expectedDate.toISOString().slice(0, 10)
          : "",
        notes: order.notes ?? "",
        total: Number(order.total),
        productId: item?.productId ?? null,
        productSku: item?.product.sku ?? "",
        productName: item?.product.name ?? "",
        quantity: item?.quantity ?? 0,
        unitPrice: item ? Number(item.unitPrice) : 0,
      };
    });

    res.json(formattedOrders);
  } catch (error) {
    console.error("Get purchase orders error:", error);
    res.status(500).json({ message: "Failed to fetch purchase orders." });
  }
});

// POST create purchase order
router.post("/", async (req: Request, res: Response) => {
  try {
    const {
      orderNumber,
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      status,
      orderDate,
      expectedDate,
      notes,
    } = req.body;

    const qty = Number(quantity);
    const price = Number(unitPrice);
    const selectedStatus = status || "Pending";

    if (
      !Number.isInteger(Number(supplierId)) ||
      Number(supplierId) <= 0 ||
      !Number.isInteger(Number(warehouseId)) ||
      Number(warehouseId) <= 0 ||
      !productSku ||
      !Number.isInteger(qty) ||
      qty <= 0 ||
      !Number.isFinite(price) ||
      price < 0 ||
      !validStatuses.includes(selectedStatus)
    ) {
      res.status(400).json({ message: "Please provide valid order details." });
      return;
    }

    const [product, supplier, warehouse] = await Promise.all([
      prisma.product.findUnique({
        where: { sku: String(productSku) },
      }),
      prisma.supplier.findUnique({
        where: { id: Number(supplierId) },
      }),
      prisma.warehouse.findUnique({
        where: { id: Number(warehouseId) },
      }),
    ]);

    if (!product) {
      res.status(404).json({ message: "Product not found." });
      return;
    }

    if (!supplier) {
      res.status(404).json({ message: "Supplier not found." });
      return;
    }

    if (!warehouse) {
      res.status(404).json({ message: "Warehouse not found." });
      return;
    }

    const order = await prisma.$transaction(async (tx) => {
      const createdOrder = await tx.purchaseOrder.create({
        data: {
          orderNumber: orderNumber || undefined,
          supplierId: Number(supplierId),
          warehouseId: Number(warehouseId),
          status: selectedStatus,
          orderDate: orderDate ? new Date(orderDate) : new Date(),
          expectedDate: expectedDate ? new Date(expectedDate) : null,
          notes: notes || null,
          total: qty * price,
          items: {
            create: {
              productId: product.id,
              quantity: qty,
              unitPrice: price,
            },
          },
        },
        include: {
          supplier: true,
          warehouse: true,
          items: { include: { product: true } },
        },
      });

      // If the order is created as Received, record its stock immediately.
      if (selectedStatus === "Received") {
        await receiveStock(
          tx,
          product.id,
          Number(warehouseId),
          qty
        );
      }

      return createdOrder;
    });

    res.status(201).json(order);
  } catch (error) {
    console.error("Create purchase order error:", error);
    res.status(500).json({ message: "Failed to create purchase order." });
  }
});

// PUT update purchase order
router.put("/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid purchase order ID." });
      return;
    }

    const existingOrder = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existingOrder) {
      res.status(404).json({ message: "Purchase order not found." });
      return;
    }

    const {
      orderNumber,
      supplierId,
      warehouseId,
      productSku,
      quantity,
      unitPrice,
      status,
      orderDate,
      expectedDate,
      notes,
    } = req.body;

    if (status !== undefined && !validStatuses.includes(status)) {
      res.status(400).json({ message: "Invalid purchase order status." });
      return;
    }

    const currentItem = existingOrder.items[0];

    // A received order has already changed stock. Its stock details cannot
    // be changed or received again.
    if (existingOrder.status === "Received") {
      const stockDetailsChanged =
        status !== undefined && status !== "Received" ||
        warehouseId !== undefined &&
          Number(warehouseId) !== existingOrder.warehouseId ||
        quantity !== undefined &&
          Number(quantity) !== currentItem?.quantity ||
        productSku !== undefined &&
          String(productSku) !==
            (await prisma.product.findUnique({
              where: { id: currentItem?.productId ?? -1 },
              select: { sku: true },
            }))?.sku ||
        unitPrice !== undefined &&
          Number(unitPrice) !== Number(currentItem?.unitPrice);

      if (stockDetailsChanged) {
        res.status(400).json({
          message:
            "This order has already been received. Its product, quantity, warehouse and status cannot be changed.",
        });
        return;
      }
    }

    const updateData: any = {};

    if (orderNumber !== undefined) {
      updateData.orderNumber = orderNumber || null;
    }

    if (supplierId !== undefined) {
      const supplier = await prisma.supplier.findUnique({
        where: { id: Number(supplierId) },
      });

      if (!supplier) {
        res.status(404).json({ message: "Supplier not found." });
        return;
      }

      updateData.supplierId = Number(supplierId);
    }

    if (warehouseId !== undefined) {
      const warehouse = await prisma.warehouse.findUnique({
        where: { id: Number(warehouseId) },
      });

      if (!warehouse) {
        res.status(404).json({ message: "Warehouse not found." });
        return;
      }

      updateData.warehouseId = Number(warehouseId);
    }

    if (status !== undefined) updateData.status = status;
    if (orderDate !== undefined) updateData.orderDate = new Date(orderDate);

    if (expectedDate !== undefined) {
      updateData.expectedDate = expectedDate
        ? new Date(expectedDate)
        : null;
    }

    if (notes !== undefined) updateData.notes = notes || null;

    let newTotal = Number(existingOrder.total);
    let productIdToReceive = currentItem?.productId;
    let quantityToReceive = currentItem?.quantity;

    if (
      productSku !== undefined ||
      quantity !== undefined ||
      unitPrice !== undefined
    ) {
      const product = productSku
        ? await prisma.product.findUnique({
            where: { sku: String(productSku) },
          })
        : currentItem
          ? await prisma.product.findUnique({
              where: { id: currentItem.productId },
            })
          : null;

      if (!product) {
        res.status(404).json({ message: "Product not found." });
        return;
      }

      const qty = Number(quantity ?? currentItem?.quantity);
      const price = Number(unitPrice ?? currentItem?.unitPrice);

      if (
        !Number.isInteger(qty) ||
        qty <= 0 ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        res.status(400).json({ message: "Invalid quantity or unit price." });
        return;
      }

      productIdToReceive = product.id;
      quantityToReceive = qty;
      newTotal = qty * price;

      updateData.items = {
        deleteMany: {},
        create: {
          productId: product.id,
          quantity: qty,
          unitPrice: price,
        },
      };

      updateData.total = newTotal;
    }

    const willBeReceived =
      existingOrder.status !== "Received" &&
      (status ?? existingOrder.status) === "Received";

    if (willBeReceived && (!productIdToReceive || !quantityToReceive)) {
      res.status(400).json({
        message: "This order has no valid product to receive.",
      });
      return;
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const savedOrder = await tx.purchaseOrder.update({
        where: { id },
        data: updateData,
        include: {
          supplier: true,
          warehouse: true,
          items: { include: { product: true } },
        },
      });

      // Only a transition from a non-received status to Received adds stock.
      if (willBeReceived) {
        await receiveStock(
          tx,
          productIdToReceive!,
          savedOrder.warehouseId,
          quantityToReceive!
        );
      }

      return savedOrder;
    });

    res.json(updatedOrder);
  } catch (error) {
    console.error("Update purchase order error:", error);
    res.status(500).json({ message: "Failed to update purchase order." });
  }
});

// DELETE purchase order
router.delete("/:id", async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ message: "Invalid purchase order ID." });
      return;
    }

    const order = await prisma.purchaseOrder.findUnique({
      where: { id },
    });

    if (!order) {
      res.status(404).json({ message: "Purchase order not found." });
      return;
    }

    if (order.status === "Received") {
      res.status(400).json({
        message:
          "Received purchase orders cannot be deleted because their stock has already been recorded.",
      });
      return;
    }

    await prisma.purchaseOrder.delete({
      where: { id },
    });

    res.json({ message: "Purchase order deleted successfully." });
  } catch (error) {
    console.error("Delete purchase order error:", error);
    res.status(500).json({ message: "Failed to delete purchase order." });
  }
});

export default router;
