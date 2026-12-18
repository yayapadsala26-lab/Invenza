
import {
  toApiRecord,
  toApiRows,
  apiString,
  apiNumber,
} from "../types/api";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  ShoppingCart,
  Clock,
  CheckCircle2,
  Package,
  CalendarDays,
  Truck,
} from "lucide-react";

const API_URL = "http://localhost:5000/api";

interface Supplier {
  id: number;
  name: string;
}

interface Product {
  id: number;
  sku: string;
  name: string;
  price: number;
}

interface Warehouse {
  id: number;
  name: string;
  city?: string;
}

type OrderStatus =
  | "Pending"
  | "Ordered"
  | "Received"
  | "Cancelled";

interface PurchaseOrder {
  id: number;
  orderNumber: string;
  supplierId: number;
  warehouseId: number;
  warehouseName: string;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  orderDate: string;
  expectedDate: string;
  status: OrderStatus;
  notes: string;
}

interface PurchaseOrderForm {
  supplierId: string;
  warehouseId: string;
  productSku: string;
  quantity: string;
  unitPrice: string;
  orderDate: string;
  expectedDate: string;
  status: OrderStatus;
  notes: string;
}

const today = new Date().toISOString().split("T")[0];

const emptyForm: PurchaseOrderForm = {
  supplierId: "",
  warehouseId: "",
  productSku: "",
  quantity: "1",
  unitPrice: "",
  orderDate: today,
  expectedDate: "",
  status: "Pending",
  notes: "",
};

async function getResponse<T>(response: Response): Promise<T> {
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const record = toApiRecord(data);
    throw new Error(
      apiString(record.message, "Something went wrong.")
    );
  }

  return data as T;
}

function asArray(value: unknown) {
  const root = toApiRecord(value);

  if (Array.isArray(value)) {
    return toApiRows(value);
  }

  if (Array.isArray(root.data)) {
    return toApiRows(root.data);
  }

  if (Array.isArray(root.rows)) {
    return toApiRows(root.rows);
  }

  if (Array.isArray(root.orders)) {
    return toApiRows(root.orders);
  }

  return [];
}

function normalizeSuppliers(data: unknown): Supplier[] {
  return asArray(data).map((item) => ({
    id: apiNumber(item.id ?? item.supplier_id),
    name: apiString(item.name, "Unnamed supplier"),
  }));
}

function normalizeProducts(data: unknown): Product[] {
  return asArray(data).map((item) => ({
    id: apiNumber(item.id ?? item.product_id),
    sku: apiString(item.sku ?? item.product_sku),
    name: apiString(item.name ?? item.product_name, "Unnamed product"),
    price: apiNumber(item.price ?? item.unit_price),
  }));
}

function normalizeWarehouses(data: unknown): Warehouse[] {
  return asArray(data).map((item) => ({
    id: apiNumber(item.id ?? item.warehouse_id),
    name: apiString(item.name ?? item.warehouse_name, "Unnamed warehouse"),
    city: apiString(item.city),
  }));
}

function normalizeStatus(value: unknown): OrderStatus {
  const status = apiString(value);

  if (status === "Approved") return "Ordered";

  if (
    status === "Pending" ||
    status === "Ordered" ||
    status === "Received" ||
    status === "Cancelled"
  ) {
    return status;
  }

  return "Pending";
}

function normalizeOrders(data: unknown): PurchaseOrder[] {
  return asArray(data).map((item) => {
    const rawOrderDate = apiString(
      item.orderDate ?? item.order_date
    );

    const rawExpectedDate = apiString(
      item.expectedDate ?? item.expected_date
    );

    return {
      id: apiNumber(item.id ?? item.order_id),
      orderNumber: apiString(
        item.orderNumber ?? item.order_number,
        `PO-${item.id ?? item.order_id ?? ""}`
      ),
      supplierId: apiNumber(
        item.supplierId ?? item.supplier_id
      ),
      warehouseId: apiNumber(
        item.warehouseId ?? item.warehouse_id
      ),
      warehouseName: apiString(
        item.warehouseName ?? item.warehouse_name
      ),
      productSku: apiString(
        item.productSku ?? item.product_sku ?? item.sku
      ),
      productName: apiString(
        item.productName ?? item.product_name ?? item.name,
        "Unknown product"
      ),
      quantity: apiNumber(item.quantity),
      unitPrice: apiNumber(
        item.unitPrice ?? item.unit_price ?? item.unit_cost
      ),
      orderDate: rawOrderDate
        ? rawOrderDate.slice(0, 10)
        : "",
      expectedDate: rawExpectedDate
        ? rawExpectedDate.slice(0, 10)
        : "",
      status: normalizeStatus(item.status),
      notes: apiString(item.notes),
    };
  });
}

export default function PurchaseOrders() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  const [form, setForm] = useState<PurchaseOrderForm>(emptyForm);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const editingReceivedOrder = orders.find(
    (order) =>
      order.id === editingId && order.status === "Received"
  );

  const loadData = async () => {
    setLoading(true);
    setPageError("");

    try {
      const [
        ordersResponse,
        suppliersResponse,
        productsResponse,
        warehousesResponse,
      ] = await Promise.all([
        fetch(`${API_URL}/purchase-orders`),
        fetch(`${API_URL}/suppliers`),
        fetch(`${API_URL}/products`),
        fetch(`${API_URL}/warehouses`),
      ]);

      const [
        ordersData,
        suppliersData,
        productsData,
        warehousesData,
      ] = await Promise.all([
        getResponse<unknown>(ordersResponse),
        getResponse<unknown>(suppliersResponse),
        getResponse<unknown>(productsResponse),
        getResponse<unknown>(warehousesResponse),
      ]);

      setOrders(normalizeOrders(ordersData));
      setSuppliers(normalizeSuppliers(suppliersData));
      setProducts(normalizeProducts(productsData));
      setWarehouses(normalizeWarehouses(warehousesData));
    } catch (err) {
      setPageError(
        err instanceof Error
          ? err.message
          : "Failed to load purchase orders."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const getSupplierName = (id: number) =>
    suppliers.find((supplier) => supplier.id === id)?.name ??
    "Unknown supplier";

  const getProductName = (sku: string) =>
    products.find((product) => product.sku === sku)?.name ??
    "Unknown product";

  const getWarehouseName = (id: number, savedName?: string) =>
    savedName ||
    warehouses.find((warehouse) => warehouse.id === id)?.name ||
    "Unknown warehouse";

  const filteredOrders = useMemo(() => {
    const term = search.toLowerCase().trim();

    return orders.filter((order) => {
      const matchesSearch = [
        order.orderNumber,
        getSupplierName(order.supplierId),
        order.productName,
        order.productSku,
        getWarehouseName(order.warehouseId, order.warehouseName),
        order.status,
      ].some((value) =>
        String(value ?? "").toLowerCase().includes(term)
      );

      const matchesStatus =
        statusFilter === "All" || order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, suppliers, products, warehouses, search, statusFilter]);

  const totalValue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce(
      (sum, order) =>
        sum + order.quantity * order.unitPrice,
      0
    );

  const pendingCount = orders.filter(
    (order) =>
      order.status === "Pending" ||
      order.status === "Ordered"
  ).length;

  const receivedCount = orders.filter(
    (order) => order.status === "Received"
  ).length;

  const openAddModal = () => {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setIsModalOpen(true);
  };

  const openEditModal = (order: PurchaseOrder) => {
    setEditingId(order.id);

    setForm({
      supplierId: String(order.supplierId),
      warehouseId: String(order.warehouseId),
      productSku: order.productSku,
      quantity: String(order.quantity),
      unitPrice: String(order.unitPrice),
      orderDate: order.orderDate || today,
      expectedDate: order.expectedDate || "",
      status: order.status,
      notes: order.notes || "",
    });

    setError("");
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;

    setIsModalOpen(false);
    setEditingId(null);
    setForm(emptyForm);
    setError("");
  };

  const updateForm = (
    field: keyof PurchaseOrderForm,
    value: string
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleProductChange = (sku: string) => {
    const selectedProduct = products.find(
      (product) => product.sku === sku
    );

    setForm((previous) => ({
      ...previous,
      productSku: sku,
      unitPrice: selectedProduct
        ? String(selectedProduct.price)
        : previous.unitPrice,
    }));
  };

  const handleSubmit = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    const supplierId = Number(form.supplierId);
    const warehouseId = Number(form.warehouseId);
    const quantity = Number(form.quantity);
    const unitPrice = Number(form.unitPrice);

    if (!supplierId || !warehouseId || !form.productSku) {
      setError(
        "Please select a supplier, warehouse and product."
      );
      return;
    }

    if (
      !Number.isInteger(quantity) ||
      quantity <= 0
    ) {
      setError("Quantity must be a positive whole number.");
      return;
    }

    if (
      form.unitPrice.trim() === "" ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      setError("Enter a valid unit price.");
      return;
    }

    if (!form.orderDate) {
      setError("Please select an order date.");
      return;
    }

    if (
      form.expectedDate &&
      form.expectedDate < form.orderDate
    ) {
      setError(
        "Expected delivery date cannot be before the order date."
      );
      return;
    }

    if (editingReceivedOrder) {
      setError(
        "A received purchase order cannot be edited because its stock has already been added."
      );
      return;
    }

    const payload = {
      supplierId,
      warehouseId,
      productSku: form.productSku,
      quantity,
      unitPrice,
      orderDate: form.orderDate,
      expectedDate: form.expectedDate || null,
      status: form.status,
      notes: form.notes.trim(),
    };

    setSaving(true);

    try {
      const url = editingId
        ? `${API_URL}/purchase-orders/${editingId}`
        : `${API_URL}/purchase-orders`;

      const response = await fetch(url, {
        method: editingId ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      await getResponse<unknown>(response);

      closeModal();
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save purchase order."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteOrder = async (id: number) => {
    const order = orders.find((item) => item.id === id);

    if (!order) return;

    if (order.status === "Received") {
      window.alert(
        "A received purchase order cannot be deleted because its stock has already been added."
      );
      return;
    }

    const confirmed = window.confirm(
      "Are you sure you want to delete this purchase order?"
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `${API_URL}/purchase-orders/${id}`,
        { method: "DELETE" }
      );

      await getResponse<unknown>(response);
      await loadData();
    } catch (err) {
      window.alert(
        err instanceof Error
          ? err.message
          : "Failed to delete purchase order."
      );
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const formatDate = (date: string) => {
    if (!date) return "—";

    const parsed = new Date(`${date}T00:00:00`);

    if (Number.isNaN(parsed.getTime())) return date;

    return parsed.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const getStatusClass = (status: OrderStatus) => {
    switch (status) {
      case "Received":
        return "status-received";
      case "Ordered":
        return "status-ordered";
      case "Cancelled":
        return "status-cancelled";
      default:
        return "status-pending";
    }
  };

  return (
    <div className="purchase-orders-page">
      <div className="page-heading">
        <div>
          <h1>Purchase Orders</h1>
          <p>
            Manage supplier orders, expected deliveries and incoming stock.
          </p>
        </div>

        <button
          className="primary-btn"
          onClick={openAddModal}
        >
          <Plus size={18} />
          Create Purchase Order
        </button>
      </div>

      {pageError && (
        <div className="purchase-error">
          {pageError}
          <button type="button" onClick={() => void loadData()}>
            Try again
          </button>
        </div>
      )}

      <div className="purchase-stats">
        <div className="purchase-stat-card">
          <div className="purchase-stat-icon">
            <ShoppingCart size={21} />
          </div>
          <div>
            <p>Total Purchase Value</p>
            <h2>{formatCurrency(totalValue)}</h2>
          </div>
        </div>

        <div className="purchase-stat-card">
          <div className="purchase-stat-icon purchase-icon-yellow">
            <Clock size={21} />
          </div>
          <div>
            <p>Pending / Ordered</p>
            <h2>{pendingCount}</h2>
          </div>
        </div>

        <div className="purchase-stat-card">
          <div className="purchase-stat-icon purchase-icon-green">
            <CheckCircle2 size={21} />
          </div>
          <div>
            <p>Received Orders</p>
            <h2>{receivedCount}</h2>
          </div>
        </div>

        <div className="purchase-stat-card">
          <div className="purchase-stat-icon purchase-icon-purple">
            <Package size={21} />
          </div>
          <div>
            <p>Total Orders</p>
            <h2>{orders.length}</h2>
          </div>
        </div>
      </div>

      <section className="panel purchase-panel">
        <div className="purchase-toolbar">
          <div className="purchase-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search order, supplier or product..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value)
            }
            className="purchase-filter"
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Ordered">Ordered</option>
            <option value="Received">Received</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        <div className="purchase-table-wrapper">
          <table className="purchase-table">
            <thead>
              <tr>
                <th>ORDER</th>
                <th>SUPPLIER</th>
                <th>PRODUCT</th>
                <th>WAREHOUSE</th>
                <th>QUANTITY</th>
                <th>TOTAL</th>
                <th>ORDER DATE</th>
                <th>EXPECTED DATE</th>
                <th>STATUS</th>
                <th>ACTIONS</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10}>
                    <div className="purchase-empty">
                      Loading purchase orders...
                    </div>
                  </td>
                </tr>
              ) : filteredOrders.length > 0 ? (
                filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.orderNumber}</strong>
                    </td>

                    <td>
                      {getSupplierName(order.supplierId)}
                    </td>

                    <td>
                      <div className="purchase-product-cell">
                        <strong>
                          {order.productName ||
                            getProductName(order.productSku)}
                        </strong>
                        <small>{order.productSku}</small>
                      </div>
                    </td>

                    <td>
                      {getWarehouseName(
                        order.warehouseId,
                        order.warehouseName
                      )}
                    </td>

                    <td>{order.quantity.toLocaleString()}</td>

                    <td>
                      <strong>
                        {formatCurrency(
                          order.quantity * order.unitPrice
                        )}
                      </strong>
                    </td>

                    <td>{formatDate(order.orderDate)}</td>

                    <td>{formatDate(order.expectedDate)}</td>

                    <td>
                      <span
                        className={`purchase-status ${getStatusClass(
                          order.status
                        )}`}
                      >
                        {order.status}
                      </span>
                    </td>

                    <td>
                      <div className="purchase-actions">
                        <button
                          type="button"
                          title="Edit order"
                          onClick={() => openEditModal(order)}
                          disabled={order.status === "Received"}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          type="button"
                          title="Delete order"
                          onClick={() => void deleteOrder(order.id)}
                          disabled={order.status === "Received"}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10}>
                    <div className="purchase-empty">
                      <div className="purchase-empty-icon">
                        <ShoppingCart size={30} />
                      </div>
                      <h3>
                        {search || statusFilter !== "All"
                          ? "No matching purchase orders"
                          : "No purchase orders yet"}
                      </h3>
                      <p>
                        {search || statusFilter !== "All"
                          ? "Try changing your search or status filter."
                          : "Create a purchase order to start tracking supplier purchases."}
                      </p>

                      {!search && statusFilter === "All" && (
                        <button
                          className="primary-btn"
                          onClick={openAddModal}
                        >
                          <Plus size={17} />
                          Create First Order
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

      {isModalOpen && (
        <div
          className="purchase-modal-overlay"
          onClick={closeModal}
        >
          <div
            className="purchase-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="purchase-modal-header">
              <div>
                <h2>
                  {editingId
                    ? "Edit Purchase Order"
                    : "Create Purchase Order"}
                </h2>
                <p>
                  Add supplier, product and delivery details.
                </p>
              </div>

              <button
                type="button"
                className="purchase-modal-close"
                onClick={closeModal}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="purchase-form-grid">
                <div className="purchase-form-group">
                  <label>Supplier *</label>
                  <select
                    value={form.supplierId}
                    onChange={(event) =>
                      updateForm("supplierId", event.target.value)
                    }
                    required
                  >
                    <option value="">Select supplier</option>
                    {suppliers.map((supplier) => (
                      <option
                        key={supplier.id}
                        value={supplier.id}
                      >
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="purchase-form-group">
                  <label>Warehouse *</label>
                  <select
                    value={form.warehouseId}
                    onChange={(event) =>
                      updateForm("warehouseId", event.target.value)
                    }
                    required
                  >
                    <option value="">Select warehouse</option>
                    {warehouses.map((warehouse) => (
                      <option
                        key={warehouse.id}
                        value={warehouse.id}
                      >
                        {warehouse.name}
                        {warehouse.city
                          ? ` — ${warehouse.city}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="purchase-form-group full-width">
                  <label>Product *</label>
                  <select
                    value={form.productSku}
                    onChange={(event) =>
                      handleProductChange(event.target.value)
                    }
                    required
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option
                        key={product.sku}
                        value={product.sku}
                      >
                        {product.name} ({product.sku})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="purchase-form-group">
                  <label>Quantity *</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={form.quantity}
                    onChange={(event) =>
                      updateForm("quantity", event.target.value)
                    }
                    required
                  />
                </div>

                <div className="purchase-form-group">
                  <label>Unit Price (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unitPrice}
                    onChange={(event) =>
                      updateForm("unitPrice", event.target.value)
                    }
                    placeholder="Enter unit price"
                    required
                  />
                </div>

                <div className="purchase-form-group">
                  <label>
                    <CalendarDays size={15} />
                    Order Date *
                  </label>
                  <input
                    type="date"
                    value={form.orderDate}
                    onChange={(event) =>
                      updateForm("orderDate", event.target.value)
                    }
                    required
                  />
                </div>

                <div className="purchase-form-group">
                  <label>
                    <Truck size={15} />
                    Expected Delivery
                  </label>
                  <input
                    type="date"
                    value={form.expectedDate}
                    min={form.orderDate}
                    onChange={(event) =>
                      updateForm("expectedDate", event.target.value)
                    }
                  />
                </div>

                <div className="purchase-form-group">
                  <label>Order Status</label>
                  <select
                    value={form.status}
                    onChange={(event) =>
                      updateForm(
                        "status",
                        event.target.value as OrderStatus
                      )
                    }
                    disabled={Boolean(editingReceivedOrder)}
                  >
                    <option value="Pending">Pending</option>
                    <option value="Ordered">Ordered</option>
                    <option value="Received">Received</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="purchase-form-group full-width">
                  <label>Notes</label>
                  <textarea
                    value={form.notes}
                    onChange={(event) =>
                      updateForm("notes", event.target.value)
                    }
                    placeholder="Additional order details..."
                    rows={3}
                  />
                </div>
              </div>

              {form.quantity && form.unitPrice && (
                <div className="purchase-total-preview">
                  <span>Order Total</span>
                  <strong>
                    {formatCurrency(
                      Math.max(0, Number(form.quantity)) *
                        Math.max(0, Number(form.unitPrice))
                    )}
                  </strong>
                </div>
              )}

              {form.status === "Received" && !editingReceivedOrder && (
                <div className="purchase-warning">
                  <CheckCircle2 size={17} />
                  Marking this order as Received will add its quantity
                  to the selected warehouse's stock.
                </div>
              )}

              {error && (
                <p className="purchase-error">{error}</p>
              )}

              <div className="purchase-form-actions">
                <button
                  type="button"
                  className="purchase-cancel-btn"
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
                  {saving
                    ? "Saving..."
                    : editingId
                      ? "Update Order"
                      : "Create Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
