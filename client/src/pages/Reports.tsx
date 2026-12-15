
import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  Package,
  TrendingUp,
  Clock,
  Truck,
  ShoppingBag,
  AlertTriangle,
  RefreshCw,
  Download,
  CalendarDays,
} from "lucide-react";
import { API_URL } from "../services/api";

type ReportRow = Record<string, string | number | boolean | null>;

type ReportKey =
  | "stockValue"
  | "topProducts"
  | "slowMoving"
  | "supplierComparison"
  | "purchaseVsSales"
  | "lowStock";

interface ReportConfig {
  key: ReportKey;
  title: string;
  description: string;
  endpoint: string;
  icon: typeof Package;
  monthFilter?: boolean;
}

const reports: ReportConfig[] = [
  {
    key: "stockValue",
    title: "Stock Value per Warehouse",
    description: "Total inventory value stored in each warehouse.",
    endpoint: "/api/reports/stock-value",
    icon: Package,
  },
  {
    key: "topProducts",
    title: "Top 10 Selling Products",
    description: "Products ranked by their monthly sales quantity.",
    endpoint: "/api/reports/top-products",
    icon: TrendingUp,
    monthFilter: true,
  },
  {
    key: "slowMoving",
    title: "Slow-Moving Products",
    description: "Products with no recorded sales in the last 90 days.",
    endpoint: "/api/reports/slow-moving",
    icon: Clock,
  },
  {
    key: "supplierComparison",
    title: "Supplier Comparison",
    description: "Compare supplier average prices and delivery lead times.",
    endpoint: "/api/reports/supplier-comparison",
    icon: Truck,
  },
  {
    key: "purchaseVsSales",
    title: "Monthly Purchases vs Sales",
    description: "Compare monthly purchase costs against sales revenue.",
    endpoint: "/api/reports/purchases-vs-sales",
    icon: ShoppingBag,
    monthFilter: true,
  },
  {
    key: "lowStock",
    title: "Low Stock & Cheapest Supplier",
    description: "Products below their reorder level and the cheapest supplier.",
    endpoint: "/api/reports/low-stock",
    icon: AlertTriangle,
  },
];

const emptyReports: Record<ReportKey, ReportRow[]> = {
  stockValue: [],
  topProducts: [],
  slowMoving: [],
  supplierComparison: [],
  purchaseVsSales: [],
  lowStock: [],
};

function normalizeRows(payload: unknown): ReportRow[] {
  if (Array.isArray(payload)) {
    return payload as ReportRow[];
  }

  if (
    payload &&
    typeof payload === "object" &&
    "data" in payload &&
    Array.isArray(payload.data)
  ) {
    return payload.data as ReportRow[];
  }

  return [];
}

function formatHeading(value: string): string {
  return value
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatValue(value: ReportRow[string]): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "number") {
    return value.toLocaleString("en-IN", {
      maximumFractionDigits: 2,
    });
  }

  return String(value);
}

function exportCSV(title: string, rows: ReportRow[]) {
  if (rows.length === 0) return;

  const columns = Object.keys(rows[0]);

  const escapeCSV = (value: unknown) => {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  };

  const csv = [
    columns.map(escapeCSV).join(","),
    ...rows.map((row) =>
      columns.map((column) => escapeCSV(row[column])).join(",")
    ),
  ].join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download =
    title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".csv";

  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}

export default function Reports() {
  const [month, setMonth] = useState(
    new Date().toISOString().slice(0, 7)
  );

  const [reportData, setReportData] =
    useState<Record<ReportKey, ReportRow[]>>(emptyReports);

  const [loading, setLoading] = useState(false);

  const [errors, setErrors] = useState<
    Partial<Record<ReportKey, string>>
  >({});

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrors({});

    const results = await Promise.allSettled(
      reports.map(async (report) => {
        const url = new URL(
  report.endpoint,
  API_URL
);
        if (report.monthFilter) {
          url.searchParams.set("month", month);
        }

        const response = await fetch(url.toString(), {
          method: "GET",
          headers: {
            Accept: "application/json",
          },
        });

        if (!response.ok) {
          throw new Error(
            `Request failed (${response.status})`
          );
        }

        const payload: unknown = await response.json();

        return {
          key: report.key,
          rows: normalizeRows(payload),
        };
      })
    );

    const nextData: Record<ReportKey, ReportRow[]> = {
      ...emptyReports,
    };

    const nextErrors: Partial<Record<ReportKey, string>> = {};

    results.forEach((result, index) => {
      const key = reports[index].key;

      if (result.status === "fulfilled") {
        nextData[result.value.key] = result.value.rows;
      } else {
        nextErrors[key] =
          result.reason instanceof Error
            ? result.reason.message
            : "Unable to load this report.";
      }
    });

    setReportData(nextData);
    setErrors(nextErrors);
    setLoading(false);
  }, [month]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const totalRecords = Object.values(reportData).reduce(
    (total, rows) => total + rows.length,
    0
  );

  const failedReports = Object.keys(errors).length;

  return (
    <section className="reports-page">
      <div className="reports-heading">
        <div>
          <span className="reports-eyebrow">
            INVENTORY INSIGHTS
          </span>

          <h1>Reports & Analysis</h1>

          <p>
            Monitor your inventory, sales, purchases and
            supplier performance in one place.
          </p>
        </div>

        <button
          type="button"
          className="reports-refresh-button"
          onClick={() => void loadReports()}
          disabled={loading}
        >
          <RefreshCw
            size={17}
            className={loading ? "reports-spinning" : ""}
          />
          {loading ? "Refreshing..." : "Refresh Reports"}
        </button>
      </div>

      <div className="reports-overview">
        <div className="reports-overview-card">
          <div className="reports-overview-icon">
            <BarChart3 size={21} />
          </div>

          <div>
            <span>Available Reports</span>
            <strong>6</strong>
          </div>
        </div>

        <div className="reports-overview-card">
          <div className="reports-overview-icon">
            <Package size={21} />
          </div>

          <div>
            <span>Loaded Records</span>
            <strong>{totalRecords.toLocaleString("en-IN")}</strong>
          </div>
        </div>

        <div className="reports-overview-card">
          <div className="reports-overview-icon">
            <AlertTriangle size={21} />
          </div>

          <div>
            <span>Report Errors</span>
            <strong>{failedReports}</strong>
          </div>
        </div>
      </div>

      <div className="reports-filter-panel">
        <div className="reports-filter-description">
          <CalendarDays size={19} />

          <div>
            <strong>Report Period</strong>
            <span>Select a month for monthly reports.</span>
          </div>
        </div>

        <input
          type="month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          aria-label="Select report month"
        />
      </div>

      <div className="reports-section-heading">
        <div>
          <h2>All Reports</h2>
          <p>Six essential inventory performance reports.</p>
        </div>
      </div>

      <div className="reports-grid">
        {reports.map((report, index) => {
          const Icon = report.icon;
          const rows = reportData[report.key];
          const error = errors[report.key];

          const columns =
            rows.length > 0 ? Object.keys(rows[0]) : [];

          return (
            <article
              className="report-card"
              key={report.key}
            >
              <div className="report-card-header">
                <div className="report-icon">
                  <Icon size={21} />
                </div>

                <span className="report-number">
                  REPORT 0{index + 1}
                </span>
              </div>

              <h3>{report.title}</h3>
              <p className="report-description">
                {report.description}
              </p>

              {report.monthFilter && (
                <span className="report-period">
                  <CalendarDays size={13} />
                  {month}
                </span>
              )}

              <div className="report-table-container">
                {loading && rows.length === 0 ? (
                  <div className="report-message">
                    Loading report...
                  </div>
                ) : error ? (
                  <div className="report-message report-error">
                    <AlertTriangle size={17} />
                    {error}
                  </div>
                ) : rows.length === 0 ? (
                  <div className="report-message">
                    No report data available.
                  </div>
                ) : (
                  <div className="report-table-scroll">
                    <table className="report-table">
                      <thead>
                        <tr>
                          {columns.map((column) => (
                            <th key={column}>
                              {formatHeading(column)}
                            </th>
                          ))}
                        </tr>
                      </thead>

                      <tbody>
                        {rows.map((row, rowIndex) => (
                          <tr key={rowIndex}>
                            {columns.map((column) => (
                              <td key={column}>
                                {formatValue(row[column])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="report-card-footer">
                <span>
                  {rows.length}{" "}
                  {rows.length === 1 ? "record" : "records"}
                </span>

                <button
                  type="button"
                  onClick={() => exportCSV(report.title, rows)}
                  disabled={rows.length === 0}
                  className="report-export-button"
                >
                  <Download size={15} />
                  Export CSV
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}