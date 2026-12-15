
import { useCallback, useEffect, useState } from "react";
import {
  Package,
  Truck,
  Warehouse,
  AlertTriangle,
  Boxes,
  ArrowUpRight,
  CircleCheck,
  CircleAlert,
  ShoppingBag,
  RefreshCw,
  ArrowDownToLine,
  ArrowUpFromLine,
} from "lucide-react";

import { apiRequest } from "../services/api";

interface Product {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  createdAt?: string;
}

interface LowStockProduct extends Product {
  id: number;
  reorderLevel: number;
}

interface StockMovement {
  id: number;
  type: "IN" | "OUT" | "ADJUST";
  quantity: number;
  date: string;
  productName: string;
  sku: string;
  warehouseName: string;
}

interface WarehouseSummary {
  id: number;
  name: string;
  city: string | null;
  totalStock: number;
  productCount: number;
}

interface Order {
  id: number;
  orderNumber: string | null;
  status: string;
  total: number | string;
  orderDate: string;
  supplierName?: string;
  customerName?: string | null;
  warehouseName: string;
}

interface DashboardData {
  success: boolean;
  statistics: {
    totalProducts: number;
    totalSuppliers: number;
    totalWarehouses: number;
    totalStockUnits: number;
    lowStockCount: number;
    outOfStockCount: number;
    totalInventoryValue: number;
  };
  lowStockProducts: LowStockProduct[];
  recentProducts: Product[];
  recentMovements: StockMovement[];
  warehouseSummary: WarehouseSummary[];
  recentPurchaseOrders: Order[];
  recentSalesOrders: Order[];
}

const formatNumber = (value: number) =>
  Number(value || 0).toLocaleString("en-IN");

const formatCurrency = (value: number | string) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

export default function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refreshDashboard = useCallback(async () => {
    try {
      setError("");

      const result = await apiRequest<DashboardData>(
        "/api/dashboard"
      );

      if (!result.success) {
        throw new Error("Unable to load dashboard data.");
      }

      setData(result);
    } catch (err) {
      console.error("Dashboard error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard information."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDashboard();

    const handleFocus = () => {
      void refreshDashboard();
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [refreshDashboard]);

  const stats = data?.statistics;

  const statCards = [
    {
      title: "Total Products",
      value: stats?.totalProducts ?? 0,
      note: "Products registered",
      icon: Package,
      color: "dashboard-green",
    },
    {
      title: "Total Suppliers",
      value: stats?.totalSuppliers ?? 0,
      note: "Suppliers registered",
      icon: Truck,
      color: "dashboard-blue",
    },
    {
      title: "Total Warehouses",
      value: stats?.totalWarehouses ?? 0,
      note: "Storage locations",
      icon: Warehouse,
      color: "dashboard-purple",
    },
    {
      title: "Low Stock Items",
      value: stats?.lowStockCount ?? 0,
      note: "Need attention",
      icon: AlertTriangle,
      color: "dashboard-orange",
    },
  ];

  return (
    <div className="dashboard-page">
      <div className="page-heading dashboard-heading">
        <div>
          <span className="dashboard-eyebrow">
            INVENTORY MANAGEMENT
          </span>
          <h1>Dashboard</h1>
          <p>
            Here's what's happening with your inventory today.
          </p>
        </div>

        <button
          className="dashboard-overview-label"
          onClick={() => void refreshDashboard()}
          disabled={loading}
          type="button"
        >
          <RefreshCw size={17} />
          {loading ? "Refreshing..." : "Refresh Data"}
        </button>
      </div>

      <section className="dashboard-welcome">
        <div className="dashboard-welcome-content">
          <span className="dashboard-welcome-tag">
            YOUR WORKSPACE
          </span>
          <h2>Welcome to Invenza!</h2>
          <p>
            Manage your products, suppliers, stock and orders
            from one place.
          </p>
        </div>

        <div className="dashboard-welcome-art">
          <Boxes size={74} strokeWidth={1.2} />
        </div>
      </section>

      {error && (
        <div className="product-error">
          {error}
          <button
            type="button"
            onClick={() => void refreshDashboard()}
          >
            Retry
          </button>
        </div>
      )}

      <section className="dashboard-stats">
        {statCards.map((stat) => {
          const Icon = stat.icon;

          return (
            <article
              className="dashboard-stat-card"
              key={stat.title}
            >
              <div className={`dashboard-stat-icon ${stat.color}`}>
                <Icon size={22} />
              </div>

              <div className="dashboard-stat-info">
                <p>{stat.title}</p>
                <h2>
                  {loading
                    ? "—"
                    : formatNumber(stat.value)}
                </h2>
                <small>{stat.note}</small>
              </div>

              <ArrowUpRight
                className="dashboard-stat-arrow"
                size={17}
              />
            </article>
          );
        })}
      </section>

      <section className="dashboard-summary-grid">
        <article className="dashboard-summary-card">
          <div className="dashboard-summary-icon summary-mint">
            <Boxes size={21} />
          </div>
          <div>
            <p>Total Stock Units</p>
            <h3>
              {loading
                ? "—"
                : formatNumber(stats?.totalStockUnits ?? 0)}
            </h3>
            <small>Units across your warehouses</small>
          </div>
        </article>

        <article className="dashboard-summary-card">
          <div className="dashboard-summary-icon summary-lilac">
            <ShoppingBag size={21} />
          </div>
          <div>
            <p>Inventory Value</p>
            <h3>
              {loading
                ? "—"
                : formatCurrency(stats?.totalInventoryValue ?? 0)}
            </h3>
            <small>Current product stock value</small>
          </div>
        </article>

        <article className="dashboard-summary-card">
          <div className="dashboard-summary-icon summary-peach">
            <CircleAlert size={21} />
          </div>
          <div>
            <p>Out of Stock</p>
            <h3>
              {loading
                ? "—"
                : formatNumber(stats?.outOfStockCount ?? 0)}
            </h3>
            <small>Products with zero quantity</small>
          </div>
        </article>
      </section>

      {/* Recent products */}
      <section className="panel dashboard-inventory-panel">
        <div className="dashboard-section-heading">
          <div>
            <h2>Recent Products</h2>
            <p>Your latest registered products.</p>
          </div>

          <span className="dashboard-live-label">
            <span />
            Live data
          </span>
        </div>

        {loading ? (
          <div className="dashboard-empty">
            Loading products...
          </div>
        ) : data?.recentProducts.length ? (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>CATEGORY</th>
                  <th>PRICE</th>
                  <th>QUANTITY</th>
                </tr>
              </thead>

              <tbody>
                {data.recentProducts.map((product) => (
                  <tr key={product.sku}>
                    <td>
                      <div className="dashboard-product-cell">
                        <div className="dashboard-product-icon">
                          <Package size={17} />
                        </div>
                        <strong>{product.name}</strong>
                      </div>
                    </td>
                    <td>{product.sku}</td>
                    <td>{product.category}</td>
                    <td>{formatCurrency(product.price)}</td>
                    <td>
                      <strong className="dashboard-quantity">
                        {formatNumber(product.stock)}
                      </strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            No products found in your database.
          </div>
        )}
      </section>

      {/* Low stock */}
      <section className="panel dashboard-inventory-panel">
        <div className="dashboard-section-heading">
          <div>
            <h2>Low Stock Alerts</h2>
            <p>Products that need replenishment.</p>
          </div>
          <AlertTriangle size={21} />
        </div>

        {loading ? (
          <div className="dashboard-empty">
            Loading stock alerts...
          </div>
        ) : data?.lowStockProducts.length ? (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>SKU</th>
                  <th>CATEGORY</th>
                  <th>AVAILABLE</th>
                  <th>REORDER LEVEL</th>
                </tr>
              </thead>
              <tbody>
                {data.lowStockProducts.map((product) => (
                  <tr key={product.id}>
                    <td><strong>{product.name}</strong></td>
                    <td>{product.sku}</td>
                    <td>{product.category}</td>
                    <td>{product.stock}</td>
                    <td>{product.reorderLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            <CircleCheck size={30} />
            <h3>No low-stock products</h3>
            <p>Your products are above their restocking thresholds.</p>
          </div>
        )}
      </section>

      {/* Warehouse summary */}
      <section className="panel dashboard-inventory-panel">
        <div className="dashboard-section-heading">
          <div>
            <h2>Warehouse Overview</h2>
            <p>Stock distribution across your warehouses.</p>
          </div>
          <Warehouse size={21} />
        </div>

        {loading ? (
          <div className="dashboard-empty">
            Loading warehouses...
          </div>
        ) : data?.warehouseSummary.length ? (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>WAREHOUSE</th>
                  <th>CITY</th>
                  <th>PRODUCT RECORDS</th>
                  <th>TOTAL STOCK</th>
                </tr>
              </thead>
              <tbody>
                {data.warehouseSummary.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <td><strong>{warehouse.name}</strong></td>
                    <td>{warehouse.city || "—"}</td>
                    <td>{formatNumber(warehouse.productCount)}</td>
                    <td>{formatNumber(warehouse.totalStock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            No warehouses found.
          </div>
        )}
      </section>

      {/* Stock movements */}
      <section className="panel dashboard-inventory-panel">
        <div className="dashboard-section-heading">
          <div>
            <h2>Recent Stock Movements</h2>
            <p>Latest inventory activity.</p>
          </div>
          <Boxes size={21} />
        </div>

        {loading ? (
          <div className="dashboard-empty">
            Loading stock movements...
          </div>
        ) : data?.recentMovements.length ? (
          <div className="dashboard-table-wrap">
            <table className="dashboard-table">
              <thead>
                <tr>
                  <th>PRODUCT</th>
                  <th>WAREHOUSE</th>
                  <th>MOVEMENT</th>
                  <th>QUANTITY</th>
                  <th>DATE</th>
                </tr>
              </thead>
              <tbody>
                {data.recentMovements.map((movement) => (
                  <tr key={movement.id}>
                    <td>
                      <strong>{movement.productName}</strong>
                      <br />
                      <small>{movement.sku}</small>
                    </td>
                    <td>{movement.warehouseName}</td>
                    <td>
                      {movement.type === "IN" ? (
                        <span className="dashboard-status dashboard-status-good">
                          <ArrowDownToLine size={13} /> Stock In
                        </span>
                      ) : movement.type === "OUT" ? (
                        <span className="dashboard-status dashboard-status-low">
                          <ArrowUpFromLine size={13} /> Stock Out
                        </span>
                      ) : (
                        <span className="dashboard-status">
                          Adjustment
                        </span>
                      )}
                    </td>
                    <td>{formatNumber(movement.quantity)}</td>
                    <td>{formatDate(movement.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="dashboard-empty">
            No stock movements recorded yet.
          </div>
        )}
      </section>

      {/* Recent orders */}
      <section className="dashboard-summary-grid">
        <article className="panel dashboard-inventory-panel">
          <div className="dashboard-section-heading">
            <div>
              <h2>Recent Purchase Orders</h2>
              <p>Latest supplier orders.</p>
            </div>
            <ShoppingBag size={20} />
          </div>

          {loading ? (
            <p>Loading...</p>
          ) : data?.recentPurchaseOrders.length ? (
            data.recentPurchaseOrders.map((order) => (
              <div key={order.id} className="dashboard-health-card">
                <div>
                  <strong>{order.orderNumber || `PO-${order.id}`}</strong>
                  <p>{order.supplierName}</p>
                  <small>{formatDate(order.orderDate)}</small>
                </div>
                <div>
                  <strong>{formatCurrency(order.total)}</strong>
                  <p>{order.status}</p>
                </div>
              </div>
            ))
          ) : (
            <p>No purchase orders recorded.</p>
          )}
        </article>

        <article className="panel dashboard-inventory-panel">
          <div className="dashboard-section-heading">
            <div>
              <h2>Recent Sales Orders</h2>
              <p>Latest customer orders.</p>
            </div>
            <ShoppingBag size={20} />
          </div>

          {loading ? (
            <p>Loading...</p>
          ) : data?.recentSalesOrders.length ? (
            data.recentSalesOrders.map((order) => (
              <div key={order.id} className="dashboard-health-card">
                <div>
                  <strong>{order.orderNumber || `SO-${order.id}`}</strong>
                  <p>{order.customerName || "Customer"}</p>
                  <small>{formatDate(order.orderDate)}</small>
                </div>
                <div>
                  <strong>{formatCurrency(order.total)}</strong>
                  <p>{order.status}</p>
                </div>
              </div>
            ))
          ) : (
            <p>No sales orders recorded.</p>
          )}
        </article>
      </section>

      <section className="dashboard-health-row">
        <div className="dashboard-health-card">
          <CircleCheck size={19} />
          <span>
            <strong>{loading ? "—" : formatNumber(stats?.totalProducts ?? 0)} products</strong>
            {" "}registered
          </span>
        </div>

        <div className="dashboard-health-card">
          <Warehouse size={19} />
          <span>
            <strong>{loading ? "—" : formatNumber(stats?.totalWarehouses ?? 0)} warehouses</strong>
            {" "}available
          </span>
        </div>
      </section>
    </div>
  );
}
