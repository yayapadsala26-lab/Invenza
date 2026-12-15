
import { useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  CheckCircle2,
  XCircle,
  X,
  ShoppingCart,
  ClipboardList,
  Package,
  CalendarDays,
  RefreshCw,
} from "lucide-react";

const API_URL = "http://localhost:5000/api";

type Product = {
  id: number;
  sku: string;
  name: string;
  price: number;
  stock: number;
};

type Warehouse = {
  id: number;
  name: string;
  city: string;
};

type OrderItem = {
  id?: number;
  productId: number;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
};

type SalesOrder = {
  id: number;
  orderNumber: string;
  customerName: string;
  customerEmail: string | null;
  warehouseId: number;
  warehouse?: {
    id: number;
    name: string;
    city: string;
  };
  warehouseName?: string;
  status: "Pending" | "Completed" | "Cancelled";
  orderDate: string;
  notes: string | null;
  total: number;
  items: OrderItem[];
};

type FormItem = {
  productSku: string;
  quantity: string;
  unitPrice: string;
};

const emptyForm = {
  customerName: "",
  customerEmail: "",
  warehouseId: "",
  notes: "",
};

const createEmptyItem = (): FormItem => ({
  productSku: "",
  quantity: "1",
  unitPrice: "",
});

function money(value: number | string) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value: string) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function SalesOrders() {
  const [orders, setOrders] = useState<SalesOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [formItems, setFormItems] = useState<FormItem[]>([createEmptyItem()]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setPageError("");

    try {
      const [ordersResponse, productsResponse, warehousesResponse] =
        await Promise.all([
          fetch(`${API_URL}/sales-orders`),
          fetch(`${API_URL}/products`),
          fetch(`${API_URL}/warehouses`),
        ]);

      if (!ordersResponse.ok) {
        throw new Error("Could not load sales orders.");
      }
      if (!productsResponse.ok) {
        throw new Error("Could not load products.");
      }
      if (!warehousesResponse.ok) {
        throw new Error("Could not load warehouses.");
      }

      const ordersData = await ordersResponse.json();
      const productsData = await productsResponse.json();
      const warehousesData = await warehousesResponse.json();

      setOrders(Array.isArray(ordersData) ? ordersData : []);
      setProducts(
        Array.isArray(productsData)
          ? productsData
          : productsData.products || []
      );
      setWarehouses(
        Array.isArray(warehousesData)
          ? warehousesData
          : warehousesData.warehouses || []
      );
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        order.orderNumber?.toLowerCase().includes(searchText) ||
        order.customerName?.toLowerCase().includes(searchText) ||
        order.customerEmail?.toLowerCase().includes(searchText) ||
        order.items?.some((item) =>
          item.productName?.toLowerCase().includes(searchText)
        );

      const matchesStatus =
        statusFilter === "All" || order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  const totalSales = orders
    .filter((order) => order.status === "Completed")
    .reduce((sum, order) => sum + Number(order.total || 0), 0);

  const pendingCount = orders.filter(
    (order) => order.status === "Pending"
  ).length;

  const completedCount = orders.filter(
    (order) => order.status === "Completed"
  ).length;

  const openAddModal = () => {
    setEditingOrderId(null);
    setForm(emptyForm);
    setFormItems([createEmptyItem()]);
    setError("");
    setShowModal(true);
  };

  const openEditModal = (order: SalesOrder) => {
    if (order.status !== "Pending") {
      window.alert("Only pending orders can be edited.");
      return;
    }

    setEditingOrderId(order.id);
    setForm({
      customerName: order.customerName || "",
      customerEmail: order.customerEmail || "",
      warehouseId: String(order.warehouseId || ""),
      notes: order.notes || "",
    });

    setFormItems(
      order.items?.length
        ? order.items.map((item) => ({
            productSku: item.productSku,
            quantity: String(item.quantity),
            unitPrice: String(item.unitPrice),
          }))
        : [createEmptyItem()]
    );

    setError("");
    setShowModal(true);
  };

  const closeModal = () => {
    if (saving) return;
    setShowModal(false);
    setEditingOrderId(null);
    setForm(emptyForm);
    setFormItems([createEmptyItem()]);
    setError("");
  };

  const updateItem = (
    index: number,
    field: keyof FormItem,
    value: string
  ) => {
    setFormItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    );
  };

  const selectProduct = (index: number, sku: string) => {
    const product = products.find((item) => item.sku === sku);

    setFormItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              productSku: sku,
              unitPrice: product ? String(product.price) : "",
            }
          : item
      )
    );
  };

  const addItem = () => {
    setFormItems((current) => [...current, createEmptyItem()]);
  };

  const removeItem = (index: number) => {
    setFormItems((current) =>
      current.length === 1
        ? current
        : current.filter((_, itemIndex) => itemIndex !== index)
    );
  };

  const calculatedTotal = formItems.reduce((sum, item) => {
    return (
      sum +
      Number(item.quantity || 0) * Number(item.unitPrice || 0)
    );
  }, 0);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (!form.customerName.trim()) {
      setError("Please enter the customer name.");
      return;
    }

    if (!form.warehouseId) {
      setError("Please select a warehouse.");
      return;
    }

    const preparedItems = formItems.map((item) => ({
      productSku: item.productSku,
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
    }));

    if (
      preparedItems.some(
        (item) =>
          !item.productSku ||
          !Number.isInteger(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice < 0
      )
    ) {
      setError("Please select a product and enter a valid quantity and price for every item.");
      return;
    }

    setSaving(true);

    try {
      const isEditing = editingOrderId !== null;

      const response = await fetch(
        isEditing
          ? `${API_URL}/sales-orders/${editingOrderId}`
          : `${API_URL}/sales-orders`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerName: form.customerName.trim(),
            customerEmail: form.customerEmail.trim(),
            warehouseId: Number(form.warehouseId),
            notes: form.notes.trim(),
            items: preparedItems,
          }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Could not save sales order.");
      }

      setShowModal(false);
      setEditingOrderId(null);
      setForm(emptyForm);
      setFormItems([createEmptyItem()]);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save sales order."
      );
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (
    order: SalesOrder,
    status: "Completed" | "Cancelled"
  ) => {
    const message =
      status === "Completed"
        ? "Complete this order? The quantities will be deducted from the selected warehouse."
        : "Cancel this sales order?";

    if (!window.confirm(message)) return;

    setProcessingId(order.id);
    setPageError("");

    try {
      const response = await fetch(
        `${API_URL}/sales-orders/${order.id}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Could not update order.");
      }

      await loadData();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Could not update order."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const deleteOrder = async (order: SalesOrder) => {
    if (
      !window.confirm(
        `Delete sales order ${order.orderNumber}? This cannot be undone.`
      )
    ) {
      return;
    }

    setProcessingId(order.id);
    setPageError("");

    try {
      const response = await fetch(
        `${API_URL}/sales-orders/${order.id}`,
        { method: "DELETE" }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Could not delete order.");
      }

      await loadData();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Could not delete order."
      );
    } finally {
      setProcessingId(null);
    }
  };

  const statusClass = (status: string) => {
    if (status === "Completed") return "sales-status completed";
    if (status === "Cancelled") return "sales-status cancelled";
    return "sales-status pending";
  };

  return (
    <div className="sales-page">
      <div className="sales-heading">
        <div>
          <span className="sales-eyebrow">ORDER MANAGEMENT</span>
          <h1>Sales Orders</h1>
          <p>Manage customer orders and track your sales.</p>
        </div>

        <button className="sales-primary-btn" onClick={openAddModal}>
          <Plus size={18} />
          Create Sales Order
        </button>
      </div>

      {pageError && (
        <div className="sales-error-banner">
          {pageError}
          <button onClick={() => setPageError("")} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <div className="sales-stats">
        <div className="sales-stat-card">
          <div className="sales-stat-icon purple">
            <ClipboardList size={21} />
          </div>
          <div>
            <span>Total Orders</span>
            <strong>{orders.length}</strong>
          </div>
        </div>

        <div className="sales-stat-card">
          <div className="sales-stat-icon orange">
            <CalendarDays size={21} />
          </div>
          <div>
            <span>Pending Orders</span>
            <strong>{pendingCount}</strong>
          </div>
        </div>

        <div className="sales-stat-card">
          <div className="sales-stat-icon green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <span>Completed Orders</span>
            <strong>{completedCount}</strong>
          </div>
        </div>

        <div className="sales-stat-card">
          <div className="sales-stat-icon blue">
            <ShoppingCart size={21} />
          </div>
          <div>
            <span>Completed Sales</span>
            <strong>{money(totalSales)}</strong>
          </div>
        </div>
      </div>

      <div className="sales-toolbar">
        <div className="sales-search">
          <Search size={18} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search order, customer or product..."
          />
        </div>

        <select
          className="sales-filter"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
        >
          <option value="All">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Completed">Completed</option>
          <option value="Cancelled">Cancelled</option>
        </select>

        <button
          className="sales-refresh-btn"
          onClick={() => void loadData()}
          title="Refresh"
        >
          <RefreshCw size={17} />
        </button>
      </div>

      <div className="sales-table-card">
        <div className="sales-table-top">
          <div>
            <h2>All Sales Orders</h2>
            <p>{filteredOrders.length} orders found</p>
          </div>
        </div>

        {loading ? (
          <div className="sales-empty">
            <RefreshCw size={25} />
            <p>Loading sales orders...</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="sales-empty">
            <Package size={34} />
            <h3>No sales orders found</h3>
            <p>Create an order or change your search filter.</p>
          </div>
        ) : (
          <div className="sales-table-scroll">
            <table className="sales-table">
              <thead>
                <tr>
                  <th>ORDER</th>
                  <th>CUSTOMER</th>
                  <th>WAREHOUSE</th>
                  <th>PRODUCTS</th>
                  <th>DATE</th>
                  <th>TOTAL</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong className="sales-order-number">
                        {order.orderNumber}
                      </strong>
                    </td>
                    <td>
                      <div className="sales-customer">
                        <strong>{order.customerName}</strong>
                        <span>{order.customerEmail || "No email"}</span>
                      </div>
                    </td>
                    <td>
                      {order.warehouse?.name ||
                        order.warehouseName ||
                        "—"}
                    </td>
                    <td>
                      <span className="sales-product-count">
                        {order.items?.length || 0} item(s)
                      </span>
                    </td>
                    <td>{formatDate(order.orderDate)}</td>
                    <td>
                      <strong>{money(order.total)}</strong>
                    </td>
                    <td>
                      <span className={statusClass(order.status)}>
                        {order.status}
                      </span>
                    </td>
                    <td>
                      {order.status === "Pending" ? (
                        <div className="sales-actions">
                          <button
                            className="sales-icon-btn edit"
                            title="Edit order"
                            onClick={() => openEditModal(order)}
                            disabled={processingId === order.id}
                          >
                            <Pencil size={16} />
                          </button>
                          <button
                            className="sales-icon-btn complete"
                            title="Complete order"
                            onClick={() =>
                              void updateStatus(order, "Completed")
                            }
                            disabled={processingId === order.id}
                          >
                            <CheckCircle2 size={16} />
                          </button>
                          <button
                            className="sales-icon-btn cancel"
                            title="Cancel order"
                            onClick={() =>
                              void updateStatus(order, "Cancelled")
                            }
                            disabled={processingId === order.id}
                          >
                            <XCircle size={16} />
                          </button>
                          <button
                            className="sales-icon-btn delete"
                            title="Delete order"
                            onClick={() => void deleteOrder(order)}
                            disabled={processingId === order.id}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      ) : (
                        <span className="sales-processed">Processed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="sales-modal-overlay" onMouseDown={closeModal}>
          <div
            className="sales-modal"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="sales-modal-header">
              <div>
                <span className="sales-eyebrow">
                  {editingOrderId ? "UPDATE ORDER" : "NEW ORDER"}
                </span>
                <h2>
                  {editingOrderId ? "Edit Sales Order" : "Create Sales Order"}
                </h2>
                <p>
                  {editingOrderId
                    ? "Update customer details and products for this order."
                    : "Add customer details and products for this sale."}
                </p>
              </div>
              <button
                className="sales-modal-close"
                onClick={closeModal}
                disabled={saving}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="sales-modal-body">
                {error && <div className="sales-form-error">{error}</div>}

                <div className="sales-form-grid">
                  <label className="sales-field">
                    <span>Customer Name *</span>
                    <input
                      value={form.customerName}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          customerName: event.target.value,
                        })
                      }
                      placeholder="Enter customer name"
                      required
                    />
                  </label>

                  <label className="sales-field">
                    <span>Customer Email</span>
                    <input
                      type="email"
                      value={form.customerEmail}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          customerEmail: event.target.value,
                        })
                      }
                      placeholder="customer@email.com"
                    />
                  </label>

                  <label className="sales-field sales-full-field">
                    <span>Warehouse *</span>
                    <select
                      value={form.warehouseId}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          warehouseId: event.target.value,
                        })
                      }
                      required
                    >
                      <option value="">Select warehouse</option>
                      {warehouses.map((warehouse) => (
                        <option key={warehouse.id} value={warehouse.id}>
                          {warehouse.name} — {warehouse.city}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="sales-items-heading">
                  <div>
                    <h3>Order Products</h3>
                    <p>Add the products included in this order.</p>
                  </div>
                  <button
                    type="button"
                    className="sales-add-item-btn"
                    onClick={addItem}
                  >
                    <Plus size={16} />
                    Add Product
                  </button>
                </div>

                <div className="sales-form-items">
                  {formItems.map((item, index) => (
                    <div className="sales-form-item" key={index}>
                      <div className="sales-field sales-product-field">
                        <span>Product *</span>
                        <select
                          value={item.productSku}
                          onChange={(event) =>
                            selectProduct(index, event.target.value)
                          }
                          required
                        >
                          <option value="">Select product</option>
                          {products.map((product) => (
                            <option key={product.id} value={product.sku}>
                              {product.name} ({product.sku})
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="sales-field">
                        <span>Quantity *</span>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          value={item.quantity}
                          onChange={(event) =>
                            updateItem(index, "quantity", event.target.value)
                          }
                          required
                        />
                      </label>

                      <label className="sales-field">
                        <span>Unit Price (₹) *</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unitPrice}
                          onChange={(event) =>
                            updateItem(index, "unitPrice", event.target.value)
                          }
                          required
                        />
                      </label>

                      <button
                        type="button"
                        className="sales-remove-item"
                        onClick={() => removeItem(index)}
                        disabled={formItems.length === 1}
                        title="Remove product"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  ))}
                </div>

                <label className="sales-field sales-notes-field">
                  <span>Notes</span>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(event) =>
                      setForm({ ...form, notes: event.target.value })
                    }
                    placeholder="Optional order notes..."
                  />
                </label>

                <div className="sales-total-preview">
                  <span>Order Total</span>
                  <strong>{money(calculatedTotal)}</strong>
                </div>
              </div>

              <div className="sales-modal-footer">
                <button
                  type="button"
                  className="sales-secondary-btn"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="sales-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? "Saving..."
                    : editingOrderId
                      ? "Save Changes"
                      : "Create Sales Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
