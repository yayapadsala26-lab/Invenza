import {
  toApiRecord,
  toApiRows,
  apiString,
  apiNumber,
} from "../types/api";

import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  X,
  Package,
  Warehouse,
  Boxes,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  RefreshCw,
  ClipboardList,
} from "lucide-react";

const API_URL = "http://localhost:5000/api";

interface Product {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
}

interface WarehouseItem {
  id: number;
  name: string;
  city: string | null;
}

interface StockItem {
  id: number;
  productSku: string;
  productName: string;
  warehouseId: number;
  warehouseName: string;
  quantity: number;
  category?: string;
  price?: number;
  reorderLevel?: number;
}

type MovementType = "IN" | "OUT" | "ADJUST";

interface Movement {
  id: number;
  productSku: string;
  productName: string;
  warehouseId: number;
  warehouseName: string;
  type: MovementType;
  quantity: number;
  date: string;
  reference?: string;
  notes?: string;
}

interface LegacyStockItem {
  id: number;
  productSku: string;
  warehouseId: number;
  quantity: number;
}

async function getResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong.");
  }

  return data as T;
}

function readLegacyStock(key: string): LegacyStockItem[] {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];

    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeProducts(data: unknown): Product[] {
  const root = toApiRecord(data);

  const rows = Array.isArray(data)
    ? toApiRows(data)
    : Array.isArray(root.data)
      ? toApiRows(root.data)
      : Array.isArray(root.products)
        ? toApiRows(root.products)
        : [];

  return rows.map((item) => ({
    sku: apiString(item.sku),
    name: apiString(
      item.name ?? item.productName,
      "Unnamed product"
    ),
    category: apiString(
      item.category ?? item.categoryName
    ),
    price: apiNumber(item.price ?? item.unit_price),
    stock: apiNumber(item.stock ?? item.totalStock),
  }));
}

function normalizeWarehouses(data: unknown): WarehouseItem[] {
  return toApiRows(data).map((item) => ({
    id: apiNumber(item.id ?? item.warehouse_id),
    name: apiString(
      item.name ?? item.warehouseName,
      "Unnamed warehouse"
    ),
    city:
      typeof item.city === "string" ? item.city : null,
  }));
}


export default function Stock() {
  const [stock, setStock] = useState<StockItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);

  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<"current" | "history">("current");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [productSku, setProductSku] = useState("");
  const [warehouseId, setWarehouseId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [movementType, setMovementType] = useState<MovementType>("IN");

  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setPageError("");

    try {
      const [
        productsResponse,
        warehousesResponse,
        stockResponse,
        movementsResponse,
      ] = await Promise.all([
        fetch(`${API_URL}/products`),
        fetch(`${API_URL}/warehouses`),
        fetch(`${API_URL}/stock`),
        fetch(`${API_URL}/stock/movements`),
      ]);

      const [
        productsData,
        warehousesData,
        stockData,
        movementsData,
      ] = await Promise.all([
        getResponse<any>(productsResponse),
        getResponse<any>(warehousesResponse),
        getResponse<any>(stockResponse),
        getResponse<any>(movementsResponse),
      ]);

      const loadedProducts = normalizeProducts(productsData);
      const loadedWarehouses = normalizeWarehouses(warehousesData);

      let loadedStock: StockItem[] = Array.isArray(stockData)
        ? stockData.map((item: any) => ({
            id: Number(item.id),
            productSku: String(item.productSku ?? item.sku ?? ""),
            productName: String(
              item.productName ?? item.name ?? "Unknown product"
            ),
            warehouseId: Number(item.warehouseId),
            warehouseName: String(
              item.warehouseName ?? item.warehouse ?? "Unknown warehouse"
            ),
            quantity: Number(item.quantity ?? 0),
            category: item.category,
            price: Number(item.price ?? 0),
            reorderLevel: Number(item.reorderLevel ?? 0),
          }))
        : [];

      let loadedMovements: Movement[] = Array.isArray(movementsData)
        ? movementsData.map((item: any) => ({
            id: Number(item.id),
            productSku: String(item.productSku ?? item.sku ?? ""),
            productName: String(
              item.productName ?? item.name ?? "Unknown product"
            ),
            warehouseId: Number(item.warehouseId),
            warehouseName: String(
              item.warehouseName ?? item.warehouse ?? "Unknown warehouse"
            ),
            type: item.type as MovementType,
            quantity: Number(item.quantity ?? 0),
            date: item.date,
            reference: item.reference,
            notes: item.notes,
          }))
        : [];

      // Migrate old browser stock records if they still exist.
      if (localStorage.getItem("invenza-stock") !== null) {
        const legacyRecords = readLegacyStock("invenza-stock");
        const unmatchedRecords: LegacyStockItem[] = [];

        for (const oldItem of legacyRecords) {
          const productExists = loadedProducts.some(
            (product) => product.sku === oldItem.productSku
          );

          const warehouseExists = loadedWarehouses.some(
            (warehouse) =>
              warehouse.id === Number(oldItem.warehouseId)
          );

          if (!productExists || !warehouseExists) {
            unmatchedRecords.push(oldItem);
            continue;
          }

          const alreadyExists = loadedStock.some(
            (item) =>
              item.productSku === oldItem.productSku &&
              item.warehouseId === Number(oldItem.warehouseId)
          );

          if (alreadyExists) continue;

          const response = await fetch(`${API_URL}/stock`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              productSku: oldItem.productSku,
              warehouseId: Number(oldItem.warehouseId),
              quantity: Number(oldItem.quantity),
            }),
          });

          await getResponse<any>(response);
        }

        if (unmatchedRecords.length > 0) {
          const previous = readLegacyStock("invenza-stock-unmatched");

          localStorage.setItem(
            "invenza-stock-unmatched",
            JSON.stringify([...previous, ...unmatchedRecords])
          );
        }

        localStorage.removeItem("invenza-stock");

        const [updatedStockResponse, updatedMovementsResponse] =
          await Promise.all([
            fetch(`${API_URL}/stock`),
            fetch(`${API_URL}/stock/movements`),
          ]);

        const [updatedStock, updatedMovements] = await Promise.all([
          getResponse<any>(updatedStockResponse),
          getResponse<any>(updatedMovementsResponse),
        ]);

        loadedStock = Array.isArray(updatedStock)
          ? updatedStock.map((item: any) => ({
              id: Number(item.id),
              productSku: String(item.productSku ?? item.sku ?? ""),
              productName: String(item.productName ?? item.name ?? ""),
              warehouseId: Number(item.warehouseId),
              warehouseName: String(
                item.warehouseName ?? item.warehouse ?? ""
              ),
              quantity: Number(item.quantity ?? 0),
              category: item.category,
              price: Number(item.price ?? 0),
              reorderLevel: Number(item.reorderLevel ?? 0),
            }))
          : [];

        loadedMovements = Array.isArray(updatedMovements)
          ? updatedMovements.map((item: any) => ({
              id: Number(item.id),
              productSku: String(item.productSku ?? item.sku ?? ""),
              productName: String(item.productName ?? item.name ?? ""),
              warehouseId: Number(item.warehouseId),
              warehouseName: String(
                item.warehouseName ?? item.warehouse ?? ""
              ),
              type: item.type as MovementType,
              quantity: Number(item.quantity ?? 0),
              date: item.date,
              reference: item.reference,
              notes: item.notes,
            }))
          : [];
      }

      setProducts(loadedProducts);
      setWarehouses(loadedWarehouses);
      setStock(loadedStock);
      setMovements(loadedMovements);
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Failed to load stock data."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const getProductName = (sku: string, savedName?: string) =>
    savedName ||
    products.find(
      (product) => String(product.sku).trim() === String(sku).trim()
    )?.name ||
    "Unknown product";

  const getWarehouseName = (id: number, savedName?: string) =>
    savedName ||
    warehouses.find(
      (warehouse) => warehouse.id === Number(id)
    )?.name ||
    "Unknown warehouse";

  const filteredStock = useMemo(() => {
    const term = search.toLowerCase().trim();

    return stock.filter((item) => {
      const productName = getProductName(
        item.productSku,
        item.productName
      ).toLowerCase();

      const warehouseName = getWarehouseName(
        item.warehouseId,
        item.warehouseName
      ).toLowerCase();

      return (
        productName.includes(term) ||
        warehouseName.includes(term) ||
        item.productSku.toLowerCase().includes(term)
      );
    });
  }, [stock, products, warehouses, search]);

  const filteredMovements = useMemo(() => {
    const term = search.toLowerCase().trim();

    return movements.filter((item) =>
      [
        item.productName,
        item.productSku,
        item.warehouseName,
        item.type,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(term)
      )
    );
  }, [movements, search]);

  const totalUnits = stock.reduce(
    (sum, item) => sum + item.quantity,
    0
  );

  const lowStockCount = stock.filter(
    (item) =>
      item.quantity > 0 &&
      item.quantity <= (item.reorderLevel || 10)
  ).length;

  const outOfStockCount = stock.filter(
    (item) => item.quantity === 0
  ).length;

  const openMovementModal = (type: MovementType = "IN") => {
    setProductSku("");
    setWarehouseId("");
    setQuantity("");
    setMovementType(type);
    setError("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setIsModalOpen(false);
    setError("");
  };

  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    const parsedQuantity = Number(quantity);
    const parsedWarehouseId = Number(warehouseId);

    if (!productSku || !warehouseId) {
      setError("Please select both a product and a warehouse.");
      return;
    }

    if (
      quantity.trim() === "" ||
      !Number.isInteger(parsedQuantity) ||
      parsedQuantity < 0
    ) {
      setError("Enter a valid whole quantity (0 or greater).");
      return;
    }

    if (movementType !== "ADJUST" && parsedQuantity <= 0) {
      setError("Stock In and Stock Out quantities must be greater than 0.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`${API_URL}/stock/movements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSku,
          warehouseId: parsedWarehouseId,
          type: movementType,
          quantity: parsedQuantity,
        }),
      });

      await getResponse<any>(response);

      setIsModalOpen(false);
      setQuantity("");
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to record stock movement."
      );
    } finally {
      setSaving(false);
    }
  };

  const getStockStatus = (amount: number, reorderLevel?: number) => {
    const threshold = reorderLevel || 10;

    if (amount === 0) {
      return { label: "Out of Stock", className: "stock-out" };
    }

    if (amount <= threshold) {
      return { label: "Low Stock", className: "stock-low" };
    }

    return { label: "In Stock", className: "stock-available" };
  };

  const getMovementLabel = (type: MovementType) => {
    if (type === "IN") return "Stock In";
    if (type === "OUT") return "Stock Out";
    return "Adjustment";
  };

  const formatMovementQuantity = (movement: Movement) => {
    if (movement.type === "ADJUST") {
      return `${movement.quantity > 0 ? "+" : ""}${movement.quantity}`;
    }

    return Math.abs(movement.quantity).toLocaleString();
  };

  return (
    <div className="stock-page">
      <div className="page-heading">
        <div>
          <h1>Stock Management</h1>
          <p>
            Monitor stock levels and track every inventory movement.
          </p>
        </div>

        <button
          className="primary-btn"
          onClick={() => openMovementModal("IN")}
        >
          <Plus size={18} />
          Record Movement
        </button>
      </div>

      {pageError && (
        <div className="stock-error">
          {pageError}
          <button type="button" onClick={() => void loadData()}>
            Try again
          </button>
        </div>
      )}

      <div className="stock-stats">
        <div className="stock-stat-card">
          <div className="stock-stat-icon stock-icon-green">
            <Boxes size={21} />
          </div>
          <div>
            <p>Total Stock Units</p>
            <h2>{totalUnits.toLocaleString()}</h2>
          </div>
        </div>

        <div className="stock-stat-card">
          <div className="stock-stat-icon stock-icon-yellow">
            <AlertTriangle size={21} />
          </div>
          <div>
            <p>Low Stock Records</p>
            <h2>{lowStockCount}</h2>
          </div>
        </div>

        <div className="stock-stat-card">
          <div className="stock-stat-icon stock-icon-red">
            <Package size={21} />
          </div>
          <div>
            <p>Out of Stock Records</p>
            <h2>{outOfStockCount}</h2>
          </div>
        </div>

        <div className="stock-stat-card">
          <div className="stock-stat-icon stock-icon-purple">
            <Warehouse size={21} />
          </div>
          <div>
            <p>Stock Records</p>
            <h2>{stock.length}</h2>
          </div>
        </div>
      </div>

      <div className="stock-toolbar" style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            className={
              activeTab === "current"
                ? "primary-btn"
                : "stock-cancel-btn"
            }
            onClick={() => setActiveTab("current")}
          >
            <Boxes size={17} />
            Current Stock
          </button>

          <button
            type="button"
            className={
              activeTab === "history"
                ? "primary-btn"
                : "stock-cancel-btn"
            }
            onClick={() => setActiveTab("history")}
          >
            <History size={17} />
            Movement History
          </button>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <div className="stock-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search product or warehouse..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <button
            type="button"
            className="stock-cancel-btn"
            onClick={() => void loadData()}
            disabled={loading}
            title="Refresh stock"
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>
      </div>

      {activeTab === "current" ? (
        <section className="panel stock-panel">
          <div className="stock-panel-heading">
            <div>
              <h2>Current Stock</h2>
              <p>View product quantities across your warehouses.</p>
            </div>
          </div>

          <div className="stock-table-wrapper">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>WAREHOUSE</th>
                  <th>QUANTITY</th>
                  <th>STATUS</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4}>
                      <div className="stock-empty">
                        Loading stock records...
                      </div>
                    </td>
                  </tr>
                ) : filteredStock.length > 0 ? (
                  filteredStock.map((item) => {
                    const status = getStockStatus(
                      item.quantity,
                      item.reorderLevel
                    );

                    return (
                      <tr
                        key={`${item.productSku}-${item.warehouseId}`}
                      >
                        <td>
                          <div className="stock-product-cell">
                            <div className="stock-product-icon">
                              <Package size={18} />
                            </div>
                            <div>
                              <strong>
                                {getProductName(
                                  item.productSku,
                                  item.productName
                                )}
                              </strong>
                              <small>{item.productSku}</small>
                            </div>
                          </div>
                        </td>

                        <td>
                          <div className="stock-warehouse-cell">
                            <Warehouse size={16} />
                            {getWarehouseName(
                              item.warehouseId,
                              item.warehouseName
                            )}
                          </div>
                        </td>

                        <td>
                          <strong className="stock-quantity">
                            {item.quantity.toLocaleString()}
                          </strong>
                        </td>

                        <td>
                          <span
                            className={`stock-status ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={4}>
                      <div className="stock-empty">
                        <div className="stock-empty-icon">
                          <Boxes size={30} />
                        </div>
                        <h3>
                          {search
                            ? "No matching stock found"
                            : "No stock records yet"}
                        </h3>
                        <p>
                          {search
                            ? "Try another product or warehouse name."
                            : "Record a Stock In movement to add inventory."}
                        </p>
                        {!search && (
                          <button
                            className="primary-btn"
                            onClick={() => openMovementModal("IN")}
                          >
                            <Plus size={17} />
                            Add Your First Stock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="panel stock-panel">
          <div className="stock-panel-heading">
            <div>
              <h2>Stock Movement History</h2>
              <p>
                Every recorded stock-in, stock-out and adjustment.
              </p>
            </div>
          </div>

          <div className="stock-table-wrapper">
            <table className="stock-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>WAREHOUSE</th>
                  <th>MOVEMENT</th>
                  <th>QUANTITY / CHANGE</th>
                  <th>DATE</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={5}>
                      <div className="stock-empty">
                        Loading movement history...
                      </div>
                    </td>
                  </tr>
                ) : filteredMovements.length > 0 ? (
                  filteredMovements.map((movement) => (
                    <tr key={movement.id}>
                      <td>
                        <div className="stock-product-cell">
                          <div className="stock-product-icon">
                            <Package size={18} />
                          </div>
                          <div>
                            <strong>
                              {getProductName(
                                movement.productSku,
                                movement.productName
                              )}
                            </strong>
                            <small>{movement.productSku}</small>
                          </div>
                        </div>
                      </td>

                      <td>
                        <div className="stock-warehouse-cell">
                          <Warehouse size={16} />
                          {getWarehouseName(
                            movement.warehouseId,
                            movement.warehouseName
                          )}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`stock-status ${
                            movement.type === "IN"
                              ? "stock-available"
                              : movement.type === "OUT"
                                ? "stock-out"
                                : "stock-low"
                          }`}
                        >
                          {getMovementLabel(movement.type)}
                        </span>
                      </td>

                      <td>
                        <strong className="stock-quantity">
                          {movement.type === "IN" ? "+" : ""}
                          {formatMovementQuantity(movement)}
                        </strong>
                      </td>

                      <td>
                        {new Date(movement.date).toLocaleString()}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5}>
                      <div className="stock-empty">
                        <div className="stock-empty-icon">
                          <ClipboardList size={30} />
                        </div>
                        <h3>
                          {search
                            ? "No matching movements found"
                            : "No movement history yet"}
                        </h3>
                        <p>
                          Stock movements will appear here after you record
                          Stock In, Stock Out or Adjustment.
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="panel stock-panel" style={{ marginTop: 20 }}>
        <div className="stock-panel-heading">
          <div>
            <h2>Quick Stock Actions</h2>
            <p>Record a change in your warehouse inventory.</p>
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button
            className="primary-btn"
            onClick={() => openMovementModal("IN")}
          >
            <ArrowDownCircle size={18} />
            Stock In
          </button>

          <button
            className="stock-cancel-btn"
            onClick={() => openMovementModal("OUT")}
          >
            <ArrowUpCircle size={18} />
            Stock Out
          </button>

          <button
            className="stock-cancel-btn"
            onClick={() => openMovementModal("ADJUST")}
          >
            <RefreshCw size={17} />
            Stock Adjustment
          </button>
        </div>
      </section>

      {isModalOpen && (
        <div
          className="stock-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="stock-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="stock-modal-header">
              <div>
                <h2>
                  {movementType === "IN"
                    ? "Stock In"
                    : movementType === "OUT"
                      ? "Stock Out"
                      : "Stock Adjustment"}
                </h2>
                <p>
                  {movementType === "IN"
                    ? "Add quantities to a warehouse."
                    : movementType === "OUT"
                      ? "Remove quantities from a warehouse."
                      : "Correct the current quantity to match your physical count."}
                </p>
              </div>

              <button
                className="stock-modal-close"
                onClick={closeModal}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="stock-form-group">
                <label>Movement Type *</label>
                <select
                  value={movementType}
                  onChange={(event) =>
                    setMovementType(
                      event.target.value as MovementType
                    )
                  }
                >
                  <option value="IN">Stock In</option>
                  <option value="OUT">Stock Out</option>
                  <option value="ADJUST">Stock Adjustment</option>
                </select>
              </div>

              <div className="stock-form-group">
                <label>Product *</label>
                <select
                  value={productSku}
                  onChange={(event) =>
                    setProductSku(event.target.value)
                  }
                  required
                >
                  <option value="">Select a product</option>
                  {products.map((product) => (
                    <option
                      key={product.sku}
                      value={product.sku}
                    >
                      {product.name} ({product.sku})
                    </option>
                  ))}
                </select>

                {products.length === 0 && (
                  <small className="stock-help">
                    Add a product on the Products page first.
                  </small>
                )}
              </div>

              <div className="stock-form-group">
                <label>Warehouse *</label>
                <select
                  value={warehouseId}
                  onChange={(event) =>
                    setWarehouseId(event.target.value)
                  }
                  required
                >
                  <option value="">Select a warehouse</option>
                  {warehouses.map((warehouse) => (
                    <option
                      key={warehouse.id}
                      value={warehouse.id}
                    >
                      {warehouse.name} — {warehouse.city || "No city"}
                    </option>
                  ))}
                </select>

                {warehouses.length === 0 && (
                  <small className="stock-help">
                    Add a warehouse on the Warehouses page first.
                  </small>
                )}
              </div>

              <div className="stock-form-group">
                <label>
                  {movementType === "ADJUST"
                    ? "New Counted Quantity *"
                    : "Quantity *"}
                </label>

                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder={
                    movementType === "ADJUST"
                      ? "Enter actual counted stock"
                      : "Enter quantity"
                  }
                  value={quantity}
                  onChange={(event) =>
                    setQuantity(event.target.value)
                  }
                  required
                />

                {movementType === "ADJUST" && (
                  <small className="stock-help">
                    Enter the final physical quantity, not the difference.
                  </small>
                )}
              </div>

              {error && (
                <p className="stock-error">{error}</p>
              )}

              <div className="stock-form-actions">
                <button
                  type="button"
                  className="stock-cancel-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Movement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
