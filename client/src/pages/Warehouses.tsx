
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Plus, Search, Pencil, Trash2, X, Warehouse, MapPin,
  Building2, Package, Boxes, Eye, RefreshCw, ArrowLeft,
  AlertCircle, AlertTriangle,
} from "lucide-react";

const API_URL = "http://localhost:5000/api/warehouses";

interface WarehouseItem {
  id: number;
  name: string;
  city: string;
  totalStock: number;
  productCount: number;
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

  const loadWarehouses = useCallback(async () => {
    try {
      setLoading(true);
      setPageError("");

      const response = await fetch(API_URL);
      const data = await readResponse<WarehouseItem[]>(response);

      setWarehouses(data);
    } catch (error) {
      setPageError(
        error instanceof Error ? error.message : "Unable to load warehouses."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWarehouses();
  }, [loadWarehouses]);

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
      setFormError("Please enter both the warehouse name and city.");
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
          body: JSON.stringify({ name: cleanName, city: cleanCity }),
        }
      );

      await readResponse(response);
      await loadWarehouses();
      closeForm();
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
      `Delete "${warehouse.name}" in ${warehouse.city}?\n\nWarehouses with stock or linked order history cannot be deleted.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(warehouse.id);

      const response = await fetch(`${API_URL}/${warehouse.id}`, {
        method: "DELETE",
      });

      await readResponse(response);
      await loadWarehouses();
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Unable to delete warehouse."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const openInventory = async (warehouse: WarehouseItem) => {
    try {
      setSelectedWarehouse(null);
      setInventoryError("");
      setInventoryLoading(true);

      const response = await fetch(`${API_URL}/${warehouse.id}/inventory`);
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

  const closeInventory = () => {
    setSelectedWarehouse(null);
    setInventoryError("");
  };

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
          <button className="warehouse-refresh-btn" onClick={() => {
            const current = warehouses.find(
              (item) => item.id === selectedWarehouse.warehouse.id
            );
            if (current) void openInventory(current);
          }}>
            <RefreshCw size={16} /> Refresh
          </button>
        </div>

        <div className="warehouse-stats">
          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><Boxes size={22} /></div>
            <div><p>Total Stock Units</p><h2>{selectedWarehouse.totalStock.toLocaleString()}</h2></div>
          </div>
          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><Package size={22} /></div>
            <div><p>Products Stored</p><h2>{selectedWarehouse.productCount}</h2></div>
          </div>
          <div className="warehouse-stat-card">
            <div className="warehouse-stat-icon"><MapPin size={22} /></div>
            <div><p>Warehouse City</p><h2 className="warehouse-city-stat">{selectedWarehouse.warehouse.city}</h2></div>
          </div>
        </div>

        <section className="panel warehouse-panel">
          <div className="warehouse-toolbar">
            <div>
              <h2>Products in this Warehouse</h2>
              <p>Live quantities retrieved from your PostgreSQL inventory.</p>
            </div>
          </div>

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
                </tr>
              </thead>
              <tbody>
                {inventoryLoading ? (
                  <tr><td colSpan={6}>Loading inventory...</td></tr>
                ) : selectedWarehouse.items.length > 0 ? (
                  selectedWarehouse.items.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.name}</strong></td>
                      <td className="warehouse-id">{item.sku}</td>
                      <td>{item.category}</td>
                      <td>₹{Number(item.price).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</td>
                      <td><strong>{item.quantity}</strong></td>
                      <td>
                        <span className={`warehouse-status ${
                          item.status === "In Stock"
                            ? "warehouse-status-good"
                            : item.status === "Low Stock"
                              ? "warehouse-status-low"
                              : "warehouse-status-out"
                        }`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6}>
                      <div className="warehouse-empty">
                        <Package size={36} />
                        <h3>No stock in this warehouse</h3>
                        <p>Products assigned to this warehouse will appear here.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="warehouses-page">
      <div className="page-heading warehouse-heading">
        <div>
          <span className="warehouse-eyebrow">INVENTORY MANAGEMENT</span>
          <h1>Warehouses</h1>
          <p>Manage storage locations and monitor inventory across your warehouses.</p>
        </div>

        <div className="warehouse-heading-actions">
          <button className="warehouse-refresh-btn" onClick={() => void loadWarehouses()} disabled={loading}>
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
        <span><Building2 size={17} /> {emptyWarehouses} warehouse{emptyWarehouses === 1 ? "" : "s"} currently have no stock</span>
        <span>{filteredWarehouses.length} of {warehouses.length} warehouses shown</span>
      </div>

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
              <button className="warehouse-clear-search" onClick={() => setSearch("")} aria-label="Clear search">
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {pageError && (
          <div className="warehouse-error">
            <AlertCircle size={17} /> {pageError}
            <button onClick={() => void loadWarehouses()}>Try Again</button>
          </div>
        )}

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
                <tr><td colSpan={6}><div className="warehouse-empty">Loading warehouses...</div></td></tr>
              ) : filteredWarehouses.length > 0 ? (
                filteredWarehouses.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <td className="warehouse-id">#{String(warehouse.id).padStart(3, "0")}</td>
                    <td>
                      <div className="warehouse-name-cell">
                        <div className="warehouse-row-icon"><Warehouse size={18} /></div>
                        <strong>{warehouse.name}</strong>
                      </div>
                    </td>
                    <td><span className="warehouse-city"><MapPin size={14} />{warehouse.city || "—"}</span></td>
                    <td><span className="warehouse-count">{warehouse.productCount}</span></td>
                    <td><strong>{Number(warehouse.totalStock).toLocaleString()}</strong></td>
                    <td>
                      <div className="warehouse-actions">
                        <button className="warehouse-view-btn" onClick={() => void openInventory(warehouse)} title="View inventory" aria-label={`View ${warehouse.name} inventory`}>
                          <Eye size={16} />
                        </button>
                        <button className="warehouse-edit-btn" onClick={() => openEditForm(warehouse)} title="Edit warehouse" aria-label={`Edit ${warehouse.name}`}>
                          <Pencil size={16} />
                        </button>
                        <button className="warehouse-delete-btn" onClick={() => void handleDelete(warehouse)} disabled={deletingId === warehouse.id} title="Delete warehouse" aria-label={`Delete ${warehouse.name}`}>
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
                      <h3>{search ? "No warehouses found" : "No warehouses added yet"}</h3>
                      <p>{search ? "Try another name, city or ID." : "Add your first warehouse to start organizing inventory."}</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {inventoryLoading && (
        <div className="warehouse-loading-overlay">
          <div><RefreshCw size={22} className="warehouse-spin" /><p>Loading warehouse inventory...</p></div>
        </div>
      )}

      {inventoryError && (
        <div className="warehouse-toast-error">
          <AlertCircle size={17} /> {inventoryError}
          <button onClick={() => setInventoryError("")}><X size={16} /></button>
        </div>
      )}

      {showForm && (
        <div className="warehouse-modal-overlay" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeForm();
        }}>
          <div className="warehouse-modal">
            <div className="warehouse-modal-header">
              <div>
                <span className="warehouse-eyebrow">{editingId !== null ? "UPDATE LOCATION" : "NEW LOCATION"}</span>
                <h2>{editingId !== null ? "Edit Warehouse" : "Add New Warehouse"}</h2>
                <p>{editingId !== null ? "Update the warehouse details below." : "Enter the details of your new storage location."}</p>
              </div>
              <button className="warehouse-modal-close" onClick={closeForm} disabled={saving} type="button" aria-label="Close">
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="warehouse-form-group">
                <label>Warehouse Name <span>*</span></label>
                <input value={name} onChange={(event) => { setName(event.target.value); setFormError(""); }} placeholder="e.g. Central Warehouse" required autoFocus maxLength={100} />
              </div>

              <div className="warehouse-form-group">
                <label>City <span>*</span></label>
                <input value={city} onChange={(event) => { setCity(event.target.value); setFormError(""); }} placeholder="e.g. Ahmedabad" required maxLength={100} />
              </div>

              {formError && <div className="warehouse-form-error"><AlertTriangle size={16} />{formError}</div>}

              <div className="warehouse-form-actions">
                <button type="button" className="warehouse-cancel-btn" onClick={closeForm} disabled={saving}>Cancel</button>
                <button type="submit" className="primary-btn" disabled={saving}>
                  {saving ? "Saving..." : editingId !== null ? "Save Changes" : "Add Warehouse"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
