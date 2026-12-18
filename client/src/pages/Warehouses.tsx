
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Plus, Search, Pencil, Trash2, X, Warehouse, MapPin,
  Building2, Package, Boxes, Eye, RefreshCw, ArrowLeft,
  AlertCircle, AlertTriangle,
} from "lucide-react";

const API_URL = "http://localhost:5000/api/warehouses";
const STOCK_URL = "http://localhost:5000/api/stock";
const PRODUCTS_URL = "http://localhost:5000/api/products";

interface WarehouseItem {
  id: number;
  name: string;
  city: string;
  totalStock: number;
  productCount: number;
}

interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
}

interface ProductsResponse {
  data: Product[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
  };
  summary: {
    totalProducts: number;
    totalStock: number;
    lowStock: number;
    outOfStock: number;
    totalValue: number;
  };
}

interface InventoryItem {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: string | number;
  quantity: number;
  reorderLevel: number;
  status: "In Stock" | "Low Stock" | "Out of Stock";
}

interface WarehouseInventory {
  warehouse: {
    id: number;
    name: string;
    city: string;
  };
  items: InventoryItem[];
  totalStock: number;
  productCount: number;
}

async function readResponse<T>(response: Response): Promise<T> {
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.message || `Request failed (${response.status}).`);
  }

  return data as T;
}

export default function Warehouses() {
  const [warehouses, setWarehouses] = useState<WarehouseItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [formError, setFormError] = useState("");

  const [selectedWarehouse, setSelectedWarehouse] =
    useState<WarehouseInventory | null>(null);

  const [inventoryLoading, setInventoryLoading] = useState(false);
  const [inventoryError, setInventoryError] = useState("");

  const [showProductForm, setShowProductForm] = useState(false);
  const [selectedSku, setSelectedSku] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [productSaving, setProductSaving] = useState(false);
  const [productError, setProductError] = useState("");

  const [adjustingSku, setAdjustingSku] = useState<string | null>(null);
  const [adjustmentQuantity, setAdjustmentQuantity] = useState("");
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);

  // Load every page of products because the Products API is paginated.
  const loadAllProducts = async (): Promise<Product[]> => {
    const firstResponse = await fetch(
      `${PRODUCTS_URL}?page=1&pageSize=100`
    );

    const firstPage = await readResponse<ProductsResponse>(firstResponse);

    if (!Array.isArray(firstPage.data)) {
      throw new Error("Invalid product data received from the server.");
    }

    const allProducts = [...firstPage.data];
    const totalPages = Number(firstPage.pagination?.totalPages || 1);

    for (let currentPage = 2; currentPage <= totalPages; currentPage++) {
      const response = await fetch(
        `${PRODUCTS_URL}?page=${currentPage}&pageSize=100`
      );

      const result = await readResponse<ProductsResponse>(response);

      if (!Array.isArray(result.data)) {
        throw new Error("Invalid product data received from the server.");
      }

      allProducts.push(...result.data);
    }

    return allProducts;
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setPageError("");

      const [warehouseResponse, allProducts] = await Promise.all([
        fetch(API_URL),
        loadAllProducts(),
      ]);

      const warehouseData =
        await readResponse<WarehouseItem[]>(warehouseResponse);

      if (!Array.isArray(warehouseData)) {
        throw new Error("Invalid warehouse data received from the server.");
      }

      setWarehouses(warehouseData);
      setProducts(allProducts);
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Unable to load inventory."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredWarehouses = useMemo(
    () =>
      warehouses.filter((warehouse) =>
        `${warehouse.id} ${warehouse.name} ${warehouse.city}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [warehouses, search]
  );

  const totalStock = warehouses.reduce(
    (total, warehouse) => total + Number(warehouse.totalStock || 0),
    0
  );

  const totalProducts = warehouses.reduce(
    (total, warehouse) => total + Number(warehouse.productCount || 0),
    0
  );

  const emptyWarehouses = warehouses.filter(
    (warehouse) => Number(warehouse.totalStock || 0) === 0
  ).length;

  const uniqueCities = new Set(
    warehouses.map((warehouse) => warehouse.city.trim().toLowerCase())
  ).size;

  const openAddForm = () => {
    setEditingId(null);
    setName("");
    setCity("");
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (warehouse: WarehouseItem) => {
    setEditingId(warehouse.id);
    setName(warehouse.name);
    setCity(warehouse.city || "");
    setFormError("");
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    setShowForm(false);
    setEditingId(null);
    setName("");
    setCity("");
    setFormError("");
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const cleanName = name.trim();
    const cleanCity = city.trim();

    if (!cleanName || !cleanCity) {
      setFormError("Please enter both warehouse name and city.");
      return;
    }

    const duplicate = warehouses.some(
      (warehouse) =>
        warehouse.id !== editingId &&
        warehouse.name.trim().toLowerCase() === cleanName.toLowerCase() &&
        warehouse.city.trim().toLowerCase() === cleanCity.toLowerCase()
    );

    if (duplicate) {
      setFormError("A warehouse with this name and city already exists.");
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(
        editingId !== null ? `${API_URL}/${editingId}` : API_URL,
        {
          method: editingId !== null ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: cleanName,
            city: cleanCity,
          }),
        }
      );

      await readResponse(response);
      await loadData();

      setShowForm(false);
      setEditingId(null);
      setName("");
      setCity("");
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Unable to save warehouse."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (warehouse: WarehouseItem) => {
    const confirmed = window.confirm(
      `Delete "${warehouse.name}" in ${warehouse.city}?\n\nWarehouses with stock or linked history cannot be deleted.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(warehouse.id);

      const response = await fetch(`${API_URL}/${warehouse.id}`, {
        method: "DELETE",
      });

      await readResponse(response);
      await loadData();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Unable to delete warehouse."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openInventory = async (warehouse: WarehouseItem) => {
    await fetchInventory(warehouse.id);
  };

  const fetchInventory = async (warehouseId: number) => {
    try {
      setInventoryError("");
      setInventoryLoading(true);

      const response = await fetch(
        `${API_URL}/${warehouseId}/inventory`
      );

      const data = await readResponse<WarehouseInventory>(response);
      setSelectedWarehouse(data);
    } catch (error) {
      setInventoryError(
        error instanceof Error ? error.message : "Unable to load inventory."
      );
    } finally {
      setInventoryLoading(false);
    }
  };

  const refreshInventory = async () => {
    if (!selectedWarehouse) return;

    const warehouseId = selectedWarehouse.warehouse.id;

    await loadData();
    await fetchInventory(warehouseId);
  };

  const closeInventory = () => {
    setSelectedWarehouse(null);
    setInventoryError("");
    setShowProductForm(false);
    setAdjustingSku(null);
  };

  const availableProducts = products;

  const handleAddProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProductError("");

    if (!selectedWarehouse || !selectedSku) {
      setProductError("Please select a product.");
      return;
    }

    const parsedQuantity = Number(quantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity <= 0) {
      setProductError("Enter a valid quantity greater than zero.");
      return;
    }

    const warehouseId = selectedWarehouse.warehouse.id;

    try {
      setProductSaving(true);

      const response = await fetch(
        `${API_URL}/${warehouseId}/products`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productSku: selectedSku,
            quantity: parsedQuantity,
          }),
        }
      );

      await readResponse(response);

      setShowProductForm(false);
      setSelectedSku("");
      setQuantity("1");
      setProductError("");

      await loadData();
      await fetchInventory(warehouseId);
    } catch (error) {
      setProductError(
        error instanceof Error ? error.message : "Unable to add product."
      );
    } finally {
      setProductSaving(false);
    }
  };

  const handleAdjustment = async (
    event: FormEvent<HTMLFormElement>,
    sku: string
  ) => {
    event.preventDefault();

    if (!selectedWarehouse) return;

    const parsedQuantity = Number(adjustmentQuantity);

    if (!Number.isInteger(parsedQuantity) || parsedQuantity < 0) {
      setInventoryError("Enter a valid whole-number quantity.");
      return;
    }

    const warehouseId = selectedWarehouse.warehouse.id;

    try {
      setAdjustmentSaving(true);
      setInventoryError("");

      const response = await fetch(`${STOCK_URL}/movements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSku: sku,
          warehouseId,
          type: "ADJUST",
          quantity: parsedQuantity,
        }),
      });

      await readResponse(response);

      setAdjustingSku(null);
      setAdjustmentQuantity("");

      await loadData();
      await fetchInventory(warehouseId);
    } catch (error) {
      setInventoryError(
        error instanceof Error ? error.message : "Unable to adjust stock."
      );
    } finally {
      setAdjustmentSaving(false);
    }
  };

  const getStatus = (quantity: number) => {
    if (quantity <= 0) return "Out of Stock";
    if (quantity <= 5) return "Low Stock";
    return "In Stock";
  };

  // WAREHOUSE INVENTORY VIEW
  if (selectedWarehouse) {
    return (
      <div className="warehouses-page">
        <button className="warehouse-back-btn" onClick={closeInventory}>
          <ArrowLeft size={17} /> Back to Warehouses
        </button>

        <div className="page-heading warehouse-heading">
          <div>
            <span className="warehouse-eyebrow">WAREHOUSE INVENTORY</span>
            <h1>{selectedWarehouse.warehouse.name}</h1>
            <p>
              <MapPin size={15} />
              {selectedWarehouse.warehouse.city}
            </p>
          </div>

          <button
            className="warehouse-refresh-btn"
            onClick={() => void refreshInventory()}
            disabled={inventoryLoading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        <div className="warehouse-stats">
          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><Boxes size={22} /></div>
            <div>
              <p>Total Stock Units</p>
              <h2>{selectedWarehouse.totalStock.toLocaleString()}</h2>
            </div>
          </div>

          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><Package size={22} /></div>
            <div>
              <p>Products Stored</p>
              <h2>{selectedWarehouse.productCount}</h2>
            </div>
          </div>

          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><MapPin size={22} /></div>
            <div>
              <p>Warehouse City</p>
              <h2 className="warehouse-city-stat">
                {selectedWarehouse.warehouse.city}
              </h2>
            </div>
          </div>
        </div>

        {inventoryError && (
          <div className="warehouse-error">
            <AlertCircle size={17} /> {inventoryError}
            <button onClick={() => setInventoryError("")}>Dismiss</button>
          </div>
        )}

        <section className="panel warehouse-panel">
          <div className="warehouse-toolbar">
            <div>
              <h2>Products in this Warehouse</h2>
              <p>Manage products and their warehouse-specific quantities.</p>
            </div>

            <button
              className="primary-btn"
              onClick={() => {
                setProductError("");
                setSelectedSku("");
                setQuantity("1");
                setShowProductForm(true);
              }}
              disabled={products.length === 0}
            >
              <Plus size={18} /> Add Product
            </button>
          </div>

          {products.length === 0 && (
            <p className="warehouse-hint">
              No products have been created yet. Create products in the
              Products section first.
            </p>
          )}

          <div className="warehouse-table-wrapper">
            <table className="warehouse-table warehouse-inventory-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th>Unit Price</th>
                  <th>Quantity</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {selectedWarehouse.items.length > 0 ? (
                  selectedWarehouse.items.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td className="warehouse-id">{item.sku}</td>
                      <td>{item.category}</td>
                      <td>
                        ₹{Number(item.price).toLocaleString("en-IN", {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td><strong>{item.quantity}</strong></td>
                      <td>
                        <span className={`warehouse-status ${
                          getStatus(item.quantity) === "In Stock"
                            ? "warehouse-status-good"
                            : getStatus(item.quantity) === "Low Stock"
                              ? "warehouse-status-low"
                              : "warehouse-status-out"
                        }`}>
                          {getStatus(item.quantity)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="warehouse-edit-btn"
                          title="Adjust quantity"
                          onClick={() => {
                            setAdjustingSku(item.sku);
                            setAdjustmentQuantity(String(item.quantity));
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7}>
                      <div className="warehouse-empty">
                        <Package size={36} />
                        <h3>No products in this warehouse</h3>
                        <p>Use Add Product to assign your first product.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {showProductForm && (
          <div className="warehouse-modal-overlay">
            <div className="warehouse-modal">
              <div className="warehouse-modal-header">
                <div>
                  <span className="warehouse-eyebrow">INVENTORY ASSIGNMENT</span>
                  <h2>Add Product to Warehouse</h2>
                  <p>{selectedWarehouse.warehouse.name}</p>
                </div>

                <button
                  className="warehouse-modal-close"
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  disabled={productSaving}
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddProduct}>
                <div className="warehouse-form-group">
                  <label>Choose Product <span>*</span></label>
                  <select
                    value={selectedSku}
                    onChange={(event) => setSelectedSku(event.target.value)}
                    required
                  >
                    <option value="">Select an existing product</option>
                    {availableProducts.map((product) => (
                      <option key={product.id} value={product.sku}>
                        {product.name} ({product.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="warehouse-form-group">
                  <label>Quantity to Add <span>*</span></label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    required
                  />
                </div>

                <p className="warehouse-hint">
                  If this product is already in the warehouse, the entered
                  quantity will be added to its existing quantity.
                </p>

                {productError && (
                  <div className="warehouse-form-error">
                    <AlertTriangle size={16} /> {productError}
                  </div>
                )}

                <div className="warehouse-form-actions">
                  <button
                    type="button"
                    className="warehouse-cancel-btn"
                    onClick={() => setShowProductForm(false)}
                    disabled={productSaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={productSaving}
                  >
                    <Plus size={16} />
                    {productSaving ? "Adding..." : "Add Product"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {adjustingSku && (
          <div className="warehouse-modal-overlay">
            <div className="warehouse-modal">
              <div className="warehouse-modal-header">
                <div>
                  <span className="warehouse-eyebrow">STOCK MANAGEMENT</span>
                  <h2>Adjust Product Quantity</h2>
                  <p>{adjustingSku}</p>
                </div>

                <button
                  className="warehouse-modal-close"
                  onClick={() => setAdjustingSku(null)}
                  type="button"
                >
                  <X size={20} />
                </button>
              </div>

              <form
                onSubmit={(event) => void handleAdjustment(event, adjustingSku)}
              >
                <div className="warehouse-form-group">
                  <label>New Total Quantity <span>*</span></label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={adjustmentQuantity}
                    onChange={(event) =>
                      setAdjustmentQuantity(event.target.value)
                    }
                    required
                  />
                </div>

                <p className="warehouse-hint">
                  This sets the exact quantity in this warehouse. Other
                  warehouses remain unchanged.
                </p>

                <div className="warehouse-form-actions">
                  <button
                    type="button"
                    className="warehouse-cancel-btn"
                    onClick={() => setAdjustingSku(null)}
                    disabled={adjustmentSaving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={adjustmentSaving}
                  >
                    {adjustmentSaving ? "Updating..." : "Save Quantity"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // WAREHOUSE DIRECTORY
  return (
    <div className="warehouses-page">
      <div className="page-heading warehouse-heading">
        <div>
          <span className="warehouse-eyebrow">INVENTORY MANAGEMENT</span>
          <h1>Warehouses</h1>
          <p>Manage storage locations and monitor inventory across warehouses.</p>
        </div>

        <div className="warehouse-heading-actions">
          <button
            className="warehouse-refresh-btn"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={16} /> Refresh
          </button>
          <button className="primary-btn" onClick={openAddForm} disabled={loading}>
            <Plus size={18} /> Add Warehouse
          </button>
        </div>
      </div>

      <div className="warehouse-stats">
        <div className="warehouse-stat-card">
          <div className="warehouse-stat-icon"><Warehouse size={22} /></div>
          <div><p>Total Warehouses</p><h2>{warehouses.length}</h2></div>
        </div>
        <div className="warehouse-stat-card">
          <div className="warehouse-stat-icon"><MapPin size={22} /></div>
          <div><p>Locations / Cities</p><h2>{uniqueCities}</h2></div>
        </div>
        <div className="warehouse-stat-card">
          <div className="warehouse-stat-icon"><Boxes size={22} /></div>
          <div><p>Total Stock Units</p><h2>{totalStock.toLocaleString()}</h2></div>
        </div>
        <div className="warehouse-stat-card">
          <div className="warehouse-stat-icon"><Package size={22} /></div>
          <div><p>Product Entries</p><h2>{totalProducts}</h2></div>
        </div>
      </div>

      <div className="warehouse-secondary-summary">
        <span>
          <Building2 size={17} /> {emptyWarehouses} warehouse
          {emptyWarehouses === 1 ? "" : "s"} currently have no stock
        </span>
        <span>{filteredWarehouses.length} of {warehouses.length} warehouses shown</span>
      </div>

      {pageError && (
        <div className="warehouse-error">
          <AlertCircle size={17} /> {pageError}
          <button onClick={() => void loadData()}>Try Again</button>
        </div>
      )}

      <section className="panel warehouse-panel">
        <div className="warehouse-toolbar">
          <div>
            <h2>Warehouse Directory</h2>
            <p>View warehouse details, stock levels and storage locations.</p>
          </div>

          <div className="warehouse-search">
            <Search size={18} />
            <input
              placeholder="Search by name, city or ID..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search && (
              <button
                className="warehouse-clear-search"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        <div className="warehouse-table-wrapper">
          <table className="warehouse-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Warehouse</th>
                <th>City</th>
                <th>Products</th>
                <th>Stock Units</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>Loading warehouses...</td>
                </tr>
              ) : filteredWarehouses.length > 0 ? (
                filteredWarehouses.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <td className="warehouse-id">
                      #{String(warehouse.id).padStart(3, "0")}
                    </td>
                    <td>
                      <div className="warehouse-name-cell">
                        <div className="warehouse-row-icon">
                          <Warehouse size={18} />
                        </div>
                        <strong>{warehouse.name}</strong>
                      </div>
                    </td>
                    <td>
                      <span className="warehouse-city">
                        <MapPin size={14} /> {warehouse.city || "—"}
                      </span>
                    </td>
                    <td>
                      <span className="warehouse-count">
                        {warehouse.productCount}
                      </span>
                    </td>
                    <td>
                      <strong>
                        {Number(warehouse.totalStock).toLocaleString()}
                      </strong>
                    </td>
                    <td>
                      <div className="warehouse-actions">
                        <button
                          className="warehouse-view-btn"
                          onClick={() => void openInventory(warehouse)}
                          title="View products"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          className="warehouse-edit-btn"
                          onClick={() => openEditForm(warehouse)}
                          title="Edit warehouse"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="warehouse-delete-btn"
                          onClick={() => void handleDelete(warehouse)}
                          disabled={deletingId === warehouse.id}
                          title="Delete warehouse"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="warehouse-empty">
                      <Warehouse size={40} />
                      <h3>
                        {search ? "No warehouses found" : "No warehouses added yet"}
                      </h3>
                      <p>
                        {search
                          ? "Try another name, city or ID."
                          : "Add your first warehouse to organize inventory."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (
        <div
          className="warehouse-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div className="warehouse-modal">
            <div className="warehouse-modal-header">
              <div>
                <span className="warehouse-eyebrow">
                  {editingId !== null ? "UPDATE LOCATION" : "NEW LOCATION"}
                </span>
                <h2>
                  {editingId !== null ? "Edit Warehouse" : "Add New Warehouse"}
                </h2>
                <p>Enter your warehouse location details.</p>
              </div>

              <button
                className="warehouse-modal-close"
                onClick={closeForm}
                disabled={saving}
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="warehouse-form-group">
                <label>Warehouse Name <span>*</span></label>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    setFormError("");
                  }}
                  placeholder="e.g. Central Warehouse"
                  required
                  maxLength={100}
                />
              </div>

              <div className="warehouse-form-group">
                <label>City <span>*</span></label>
                <input
                  value={city}
                  onChange={(event) => {
                    setCity(event.target.value);
                    setFormError("");
                  }}
                  placeholder="e.g. Ahmedabad"
                  required
                  maxLength={100}
                />
              </div>

              {formError && (
                <div className="warehouse-form-error">
                  <AlertTriangle size={16} /> {formError}
                </div>
              )}

              <div className="warehouse-form-actions">
                <button
                  type="button"
                  className="warehouse-cancel-btn"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingId !== null
                      ? "Save Changes"
                      : "Add Warehouse"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inventoryLoading && (
        <div className="warehouse-loading-overlay">
          <div>
            <RefreshCw size={22} className="warehouse-spin" />
            <p>Loading warehouse inventory...</p>
          </div>
        </div>
      )}
    </div>
  );
}
