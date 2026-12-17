
import { useEffect, useMemo, useState, type FormEvent } from "react";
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
  id?: number;
  sku: string;
  name: string;
  price: number;
}

interface Warehouse {
  id: number;
  name: string;
  city?: string;
}

type OrderStatus = "Pending" | "Ordered" | "Received" | "Cancelled";

interface PurchaseOrder {
  id: number;
  orderNumber: string;
  supplierId: number;
  warehouseId: number;
  warehouseName?: string;
  productSku: string;
  productName?: string;
  quantity: number;
  unitPrice: number;
  orderDate: string;
  expectedDate: string;
  status: OrderStatus;
  notes: string;
}

const emptyForm = {
  supplierId: "",
  warehouseId: "",
  productSku: "",
  quantity: "1",
  unitPrice: "",
  orderDate: new Date().toISOString().split("T")[0],
  expectedDate: "",
  status: "Pending" as OrderStatus,
  notes: "",
};

const PurchaseOrders = () => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const editingReceivedOrder = orders.find(
    (order) => order.id === editingId && order.status === "Received"
  );

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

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

      if (
        !ordersResponse.ok ||
        !suppliersResponse.ok ||
        !productsResponse.ok ||
        !warehousesResponse.ok
      ) {
        throw new Error("Unable to load purchase order data.");
      }

      const [
        ordersData,
        suppliersData,
        productsData,
        warehousesData,
      ] = await Promise.all([
        ordersResponse.json(),
        suppliersResponse.json(),
        productsResponse.json(),
        warehousesResponse.json(),
      ]);

      setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);
setProducts(
  Array.isArray(productsData)
    ? productsData
    : Array.isArray(productsData?.data)
      ? productsData.data
      : []
);
setWarehouses(Array.isArray(warehousesData) ? warehousesData : []);

      setOrders(
        ordersData.map((order: any) => ({
          id: order.id,
          orderNumber: order.orderNumber || `PO-${order.id}`,
          supplierId: order.supplierId,
          warehouseId: order.warehouseId,
          warehouseName: order.warehouseName || "",
          productSku: order.productSku || "",
          productName: order.productName || "",
          quantity: Number(order.quantity || 0),
          unitPrice: Number(order.unitPrice || 0),
          orderDate: order.orderDate
            ? String(order.orderDate).slice(0, 10)
            : "",
          expectedDate: order.expectedDate
            ? String(order.expectedDate).slice(0, 10)
            : "",
          status: order.status,
          notes: order.notes || "",
        }))
      );
    } catch (err) {
      console.error("Purchase Orders loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const getSupplierName = (id: number) =>
    suppliers.find((supplier) => supplier.id === id)?.name ??
    "Unknown supplier";

  const getProductName = (sku: string, savedName?: string) =>
    products.find((product) => product.sku === sku)?.name ??
    savedName ??
    "Unknown product";

  const getWarehouseName = (id: number, savedName?: string) =>
    warehouses.find((warehouse) => warehouse.id === id)?.name ??
    savedName ??
    "Unknown warehouse";

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const supplier = getSupplierName(order.supplierId);
      const product = getProductName(order.productSku, order.productName);
      const warehouse = getWarehouseName(
        order.warehouseId,
        order.warehouseName
      );

      const searchText = search.toLowerCase();

      const matchesSearch =
        order.orderNumber.toLowerCase().includes(searchText) ||
        supplier.toLowerCase().includes(searchText) ||
        product.toLowerCase().includes(searchText) ||
        warehouse.toLowerCase().includes(searchText);

      const matchesStatus =
        statusFilter === "All" || order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter, suppliers, products, warehouses]);

  const totalValue = orders
    .filter((order) => order.status !== "Cancelled")
    .reduce((sum, order) => sum + order.quantity * order.unitPrice, 0);

  const pendingCount = orders.filter(
    (order) => order.status === "Pending"
  ).length;

  const orderedCount = orders.filter(
    (order) => order.status === "Ordered"
  ).length;

  const receivedCount = orders.filter(
    (order) => order.status === "Received"
  ).length;

  const openAddModal = () => {
    setEditingId(null);
    setForm({
      ...emptyForm,
      warehouseId: warehouses[0] ? String(warehouses[0].id) : "",
    });
    setError("");
    setShowModal(true);
  };

  const openEditModal = (order: PurchaseOrder) => {
    setEditingId(order.id);

    setForm({
      supplierId: String(order.supplierId),
      warehouseId: String(order.warehouseId),
      productSku: order.productSku,
      quantity: String(order.quantity),
      unitPrice: String(order.unitPrice),
      orderDate: order.orderDate,
      expectedDate: order.expectedDate,
      status: order.status,
      notes: order.notes,
    });

    setError("");
    setShowModal(true);
  };

  const handleProductChange = (sku: string) => {
    const product = products.find((item) => item.sku === sku);

    setForm((previous) => ({
      ...previous,
      productSku: sku,
      unitPrice: product ? String(product.price) : previous.unitPrice,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    const supplierId = Number(form.supplierId);
    const warehouseId = Number(form.warehouseId);
    const quantity = Number(form.quantity);
    const unitPrice = Number(form.unitPrice);

    if (!suppliers.some((supplier) => supplier.id === supplierId)) {
      setError("Please select a valid supplier.");
      return;
    }

    if (!warehouses.some((warehouse) => warehouse.id === warehouseId)) {
      setError("Please select a valid warehouse.");
      return;
    }

    if (!products.some((product) => product.sku === form.productSku)) {
      setError("Please select a valid product.");
      return;
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
      setError("Quantity must be a whole number greater than zero.");
      return;
    }

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      setError("Please enter a valid unit price.");
      return;
    }

    if (!form.orderDate || !form.expectedDate) {
      setError("Please select both order and expected delivery dates.");
      return;
    }

    if (form.expectedDate < form.orderDate) {
      setError("Expected delivery date cannot be before the order date.");
      return;
    }

    if (editingReceivedOrder) {
      const original = editingReceivedOrder;

      if (
        warehouseId !== original.warehouseId ||
        quantity !== original.quantity ||
        form.productSku !== original.productSku ||
        form.status !== "Received" ||
        unitPrice !== original.unitPrice
      ) {
        setError(
          "This order has already been received. Its product, quantity, warehouse and status cannot be changed."
        );
        return;
      }
    }

    const existingOrder = orders.find((item) => item.id === editingId);

    const orderData = {
      orderNumber:
        existingOrder?.orderNumber ||
        `PO-${Date.now().toString().slice(-8)}`,
      supplierId,
      warehouseId,
      productSku: form.productSku,
      quantity,
      unitPrice,
      orderDate: form.orderDate,
      expectedDate: form.expectedDate,
      status: form.status,
      notes: form.notes.trim(),
    };

    try {
      setSaving(true);

      const response = await fetch(
        editingId !== null
          ? `${API_URL}/purchase-orders/${editingId}`
          : `${API_URL}/purchase-orders`,
        {
          method: editingId !== null ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(orderData),
        }
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Failed to save purchase order.");
      }

      setShowModal(false);
      setEditingId(null);
      setForm(emptyForm);

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while saving the order."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteOrder = async (id: number) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this purchase order?"
      )
    ) {
      return;
    }

    try {
      const response = await fetch(`${API_URL}/purchase-orders/${id}`, {
        method: "DELETE",
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete purchase order.");
      }

      await loadData();
    } catch (err) {
      window.alert(
        err instanceof Error
          ? err.message
          : "Could not delete purchase order."
      );
    }
  };

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);

  const formatDate = (date: string) =>
    date
      ? new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  const getStatusClass = (status: OrderStatus) => status.toLowerCase();

  return (
    <div className="purchase-page">
      <div className="purchase-heading">
        <div>
          <span className="purchase-eyebrow">INVENTORY MANAGEMENT</span>
          <h1>Purchase Orders</h1>
          <p>Create and manage orders placed with your suppliers.</p>
        </div>

        <button className="purchase-primary-btn" onClick={openAddModal}>
          <Plus size={18} />
          Create Purchase Order
        </button>
      </div>

      <div className="purchase-stats">
        <div className="purchase-stat-card green">
          <div className="purchase-stat-icon"><ShoppingCart /></div>
          <span>Total Order Value</span>
          <h2>{formatCurrency(totalValue)}</h2>
          <small>Excluding cancelled orders</small>
        </div>

        <div className="purchase-stat-card orange">
          <div className="purchase-stat-icon"><Clock /></div>
          <span>Pending Orders</span>
          <h2>{pendingCount}</h2>
          <small>Awaiting processing</small>
        </div>

        <div className="purchase-stat-card blue">
          <div className="purchase-stat-icon"><Truck /></div>
          <span>Ordered</span>
          <h2>{orderedCount}</h2>
          <small>Awaiting delivery</small>
        </div>

        <div className="purchase-stat-card purple">
          <div className="purchase-stat-icon"><CheckCircle2 /></div>
          <span>Received Orders</span>
          <h2>{receivedCount}</h2>
          <small>Successfully received</small>
        </div>
      </div>

      <div className="purchase-list-card">
        <div className="purchase-list-heading">
          <div>
            <h2>All Purchase Orders</h2>
            <p>View and manage your supplier orders.</p>
          </div>
          <span className="purchase-count">{orders.length} orders</span>
        </div>

        <div className="purchase-toolbar">
          <div className="purchase-search">
            <Search size={18} />
            <input
              placeholder="Search order, supplier or product..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
          >
            <option value="All">All statuses</option>
            <option value="Pending">Pending</option>
            <option value="Ordered">Ordered</option>
            <option value="Received">Received</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <div className="purchase-empty">
            <p>Loading purchase orders...</p>
          </div>
        ) : error && orders.length === 0 ? (
          <div className="purchase-empty">
            <h3>Unable to load purchase orders</h3>
            <p>{error}</p>
            <button className="purchase-primary-btn" onClick={loadData}>
              Try Again
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="purchase-empty">
            <div className="purchase-empty-icon"><Package size={30} /></div>
            <h3>
              {orders.length === 0
                ? "No purchase orders yet"
                : "No matching orders"}
            </h3>
            <p>
              {orders.length === 0
                ? "Create your first purchase order to start tracking supplier orders."
                : "Try changing your search or status filter."}
            </p>
            {orders.length === 0 && (
              <button className="purchase-primary-btn" onClick={openAddModal}>
                <Plus size={17} /> Create your first order
              </button>
            )}
          </div>
        ) : (
          <div className="purchase-table-wrap">
            <table className="purchase-table">
              <thead>
                <tr>
                  <th>ORDER ID</th>
                  <th>SUPPLIER</th>
                  <th>PRODUCT</th>
                  <th>WAREHOUSE</th>
                  <th>QUANTITY</th>
                  <th>TOTAL</th>
                  <th>EXPECTED DATE</th>
                  <th>STATUS</th>
                  <th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((order) => (
                  <tr key={order.id}>
                    <td><strong>{order.orderNumber}</strong></td>
                    <td>{getSupplierName(order.supplierId)}</td>
                    <td>
                      {getProductName(order.productSku, order.productName)}
                    </td>
                    <td>
                      {getWarehouseName(
                        order.warehouseId,
                        order.warehouseName
                      )}
                    </td>
                    <td>{order.quantity}</td>
                    <td className="purchase-total">
                      {formatCurrency(order.quantity * order.unitPrice)}
                    </td>
                    <td>{formatDate(order.expectedDate)}</td>
                    <td>
                      <span className={`purchase-status ${getStatusClass(order.status)}`}>
                        {order.status}
                      </span>
                    </td>
                    <td>
                      <div className="purchase-actions">
                        <button
                          title="Edit order"
                          onClick={() => openEditModal(order)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          className="delete"
                          title="Delete order"
                          onClick={() => deleteOrder(order.id)}
                          disabled={order.status === "Received"}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div
          className="purchase-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setShowModal(false);
            }
          }}
        >
          <div className="purchase-modal">
            <div className="purchase-modal-header">
              <div>
                <span className="purchase-eyebrow">SUPPLIER MANAGEMENT</span>
                <h2>
                  {editingId !== null
                    ? "Edit Purchase Order"
                    : "Create Purchase Order"}
                </h2>
                <p>Enter the details of your supplier order.</p>
              </div>
              <button
                className="purchase-close"
                onClick={() => setShowModal(false)}
                type="button"
                disabled={saving}
              >
                <X />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              {error && <div className="purchase-error">{error}</div>}

              {editingReceivedOrder && (
                <div className="purchase-error">
                  This order has been received. Product, quantity, warehouse
                  and status are locked to protect your stock records.
                </div>
              )}

              <div className="purchase-form-grid">
                <label>
                  Supplier *
                  <select
                    required
                    value={form.supplierId}
                    onChange={(event) =>
                      setForm({ ...form, supplierId: event.target.value })
                    }
                  >
                    <option value="">Select supplier</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Warehouse *
                  <select
                    required
                    value={form.warehouseId}
                    disabled={!!editingReceivedOrder}
                    onChange={(event) =>
                      setForm({ ...form, warehouseId: event.target.value })
                    }
                  >
                    <option value="">Select warehouse</option>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name}
                        {warehouse.city ? ` — ${warehouse.city}` : ""}
                        {" "} (ID: {warehouse.id})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Product *
                  <select
                    required
                    value={form.productSku}
                    disabled={!!editingReceivedOrder}
                    onChange={(event) => handleProductChange(event.target.value)}
                  >
                    <option value="">Select product</option>
                    {products.map((product) => (
                      <option key={product.sku} value={product.sku}>
                        {product.name} ({product.sku})
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Quantity *
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    disabled={!!editingReceivedOrder}
                    value={form.quantity}
                    onChange={(event) =>
                      setForm({ ...form, quantity: event.target.value })
                    }
                  />
                </label>

                <label>
                  Unit Price (₹) *
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    disabled={!!editingReceivedOrder}
                    value={form.unitPrice}
                    onChange={(event) =>
                      setForm({ ...form, unitPrice: event.target.value })
                    }
                  />
                </label>

                <label>
                  Order Date *
                  <div className="purchase-date-input">
                    <CalendarDays size={17} />
                    <input
                      type="date"
                      required
                      value={form.orderDate}
                      onChange={(event) =>
                        setForm({ ...form, orderDate: event.target.value })
                      }
                    />
                  </div>
                </label>

                <label>
                  Expected Delivery *
                  <div className="purchase-date-input">
                    <CalendarDays size={17} />
                    <input
                      type="date"
                      required
                      value={form.expectedDate}
                      min={form.orderDate}
                      onChange={(event) =>
                        setForm({ ...form, expectedDate: event.target.value })
                      }
                    />
                  </div>
                </label>

                <label className="purchase-full-width">
                  Order Status
                  <select
                    value={form.status}
                    disabled={!!editingReceivedOrder}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        status: event.target.value as OrderStatus,
                      })
                    }
                  >
                    <option value="Pending">Pending</option>
                    <option value="Ordered">Ordered</option>
                    <option value="Received">Received</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </label>

                <label className="purchase-full-width">
                  Notes (Optional)
                  <textarea
                    rows={3}
                    placeholder="Add any additional order details..."
                    value={form.notes}
                    onChange={(event) =>
                      setForm({ ...form, notes: event.target.value })
                    }
                  />
                </label>
              </div>

              {form.status === "Received" && !editingReceivedOrder && (
                <p className="purchase-error">
                  Saving this order as Received will immediately add its
                  quantity to the selected warehouse's stock.
                </p>
              )}

              <div className="purchase-modal-footer">
                <div>
                  <span>Order Total</span>
                  <strong>
                    {formatCurrency(
                      (Number(form.quantity) || 0) *
                        (Number(form.unitPrice) || 0)
                    )}
                  </strong>
                </div>

                <div className="purchase-modal-buttons">
                  <button
                    type="button"
                    className="purchase-cancel-btn"
                    onClick={() => setShowModal(false)}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="purchase-primary-btn"
                    disabled={saving}
                  >
                    {saving
                      ? "Saving..."
                      : editingId !== null
                        ? "Save Changes"
                        : "Create Order"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default PurchaseOrders;
