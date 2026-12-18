
import { useEffect, useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Package,
  AlertTriangle,
  Boxes,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface Product {
  id?: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
}

interface Category {
  id: number;
  name: string;
  description: string;
}

interface Pagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

interface ProductSummary {
  totalProducts: number;
  totalStock: number;
  lowStock: number;
  outOfStock: number;
  totalValue: number;
}

interface ProductsResponse {
  data: Product[];
  pagination: Pagination;
  summary: ProductSummary;
}

interface CategoriesResponse {
  success?: boolean;
  data: Category[];
}

const API_URL = "http://localhost:5000/api/products";
const CATEGORIES_URL = "http://localhost:5000/api/categories";
const PAGE_SIZE = 10;

const EMPTY_SUMMARY: ProductSummary = {
  totalProducts: 0,
  totalStock: 0,
  lowStock: 0,
  outOfStock: 0,
  totalValue: 0,
};

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 0,
  });

  const [summary, setSummary] = useState<ProductSummary>(EMPTY_SUMMARY);

  const [showForm, setShowForm] = useState(false);
  const [editingSku, setEditingSku] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("");

  const [error, setError] = useState("");
  const [pageError, setPageError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load products using PostgreSQL search and pagination.
  const loadProducts = async () => {
    try {
      setLoading(true);
      setPageError("");

      const params = new URLSearchParams({
        search: search.trim(),
        page: String(page),
        pageSize: String(PAGE_SIZE),
      });

      const response = await fetch(`${API_URL}?${params.toString()}`);

      if (!response.ok) {
        throw new Error("Could not load products.");
      }

      const result: ProductsResponse = await response.json();

      if (!Array.isArray(result.data)) {
        throw new Error("Invalid product data received from the server.");
      }

      setProducts(result.data);
      setPagination(result.pagination);
      setSummary(result.summary);

      if (result.pagination.page !== page) {
        setPage(result.pagination.page);
      }
    } catch (err) {
      console.error(err);
      setPageError(
        err instanceof Error
          ? err.message
          : "Unable to load products. Please check that your backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  // Load real categories from PostgreSQL.
  const loadCategories = async () => {
    try {
      setCategoriesLoading(true);

      const response = await fetch(CATEGORIES_URL);

      if (!response.ok) {
        throw new Error("Unable to load product categories.");
      }

      const result: CategoriesResponse | Category[] = await response.json();

      // The categories API returns { success: true, data: [...] }.
      const categoryData = Array.isArray(result)
        ? result
        : result.data;

      if (!Array.isArray(categoryData)) {
        throw new Error("Invalid category data received from the server.");
      }

      setCategories(categoryData);
    } catch (err) {
      console.error("Load categories error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load product categories."
      );
    } finally {
      setCategoriesLoading(false);
    }
  };

  useEffect(() => {
    void loadProducts();
  }, [search, page]);

  useEffect(() => {
    void loadCategories();
  }, []);

  const generateSKU = () => {
    const highestNumber = products.reduce((highest, product) => {
      const match = product.sku.match(/^PRD-(\d+)$/);
      return match ? Math.max(highest, Number(match[1])) : highest;
    }, 0);

    return `PRD-${String(highestNumber + 1).padStart(3, "0")}`;
  };

  const openAddForm = () => {
    setEditingSku(null);
    setName("");
    setCategory("");
    setPrice("");
    setStock("");
    setError("");
    setShowForm(true);

    if (categories.length === 0) {
      void loadCategories();
    }
  };

  const openEditForm = (product: Product) => {
    setEditingSku(product.sku);
    setName(product.name);
    setCategory(product.category);
    setPrice(String(product.price));
    setStock(String(product.stock));
    setError("");
    setShowForm(true);

    if (categories.length === 0) {
      void loadCategories();
    }
  };

  const closeForm = () => {
    if (saving) return;

    setShowForm(false);
    setEditingSku(null);
    setName("");
    setCategory("");
    setPrice("");
    setStock("");
    setError("");
  };

  // Add or update a product in PostgreSQL.
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const numericPrice = Number(price);
    const numericStock = Number(stock);

    if (!trimmedName) {
      setError("Please enter a product name.");
      return;
    }

    if (!category) {
      setError("Please select a product category.");
      return;
    }

    if (
      price.trim() === "" ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      setError("Please enter a valid price.");
      return;
    }

    if (
      stock.trim() === "" ||
      !Number.isInteger(numericStock) ||
      numericStock < 0
    ) {
      setError("Stock must be a whole number and cannot be negative.");
      return;
    }

    const productExists = products.some(
      (product) =>
        product.name.toLowerCase() === trimmedName.toLowerCase() &&
        product.sku !== editingSku
    );

    if (productExists) {
      setError("A product with this name already exists.");
      return;
    }

    try {
      setSaving(true);

      const isEditing = editingSku !== null;
      const sku = editingSku ?? generateSKU();

      const response = await fetch(
        isEditing ? `${API_URL}/${encodeURIComponent(sku)}` : API_URL,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            sku,
            name: trimmedName,
            category,
            price: numericPrice,
            stock: numericStock,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save product.");
      }

      closeForm();

      if (!isEditing) {
        setPage(1);

        // If already on page 1, the page state will not change,
        // so explicitly reload the products.
        if (page === 1) {
          await loadProducts();
        }
      } else {
        await loadProducts();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete a product from PostgreSQL.
  const handleDelete = async (sku: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    try {
      setPageError("");

      const response = await fetch(
        `${API_URL}/${encodeURIComponent(sku)}`,
        { method: "DELETE" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete product.");
      }

      await loadProducts();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Could not delete product."
      );
    }
  };

  const getStockStatus = (quantity: number) => {
    if (quantity === 0) {
      return <span className="product-stock out">Out of Stock</span>;
    }

    if (quantity <= 10) {
      return <span className="product-stock low">Low Stock</span>;
    }

    return <span className="product-stock available">In Stock</span>;
  };

  const handleSearchChange = (value: string) => {
    setSearch(value);
    setPage(1);
  };

  const goToPreviousPage = () => {
    setPage((current) => Math.max(1, current - 1));
  };

  const goToNextPage = () => {
    setPage((current) =>
      Math.min(pagination.totalPages, current + 1)
    );
  };

  const firstItem =
    pagination.totalItems === 0
      ? 0
      : (pagination.page - 1) * pagination.pageSize + 1;

  const lastItem = Math.min(
    pagination.page * pagination.pageSize,
    pagination.totalItems
  );

  return (
    <div className="products-page">
      <div className="page-heading">
        <div>
          <h1>Products</h1>
          <p>Manage your inventory products and stock levels.</p>
        </div>

        <button className="primary-btn" onClick={openAddForm}>
          <Plus size={18} />
          Add Product
        </button>
      </div>

      <div className="product-stats">
        <div className="product-stat-card">
          <div className="product-stat-icon">
            <Package size={22} />
          </div>
          <div>
            <p>Total Products</p>
            <h2>{summary.totalProducts.toLocaleString("en-IN")}</h2>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon">
            <Boxes size={22} />
          </div>
          <div>
            <p>Total Stock Units</p>
            <h2>{summary.totalStock.toLocaleString("en-IN")}</h2>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon warning">
            <AlertTriangle size={22} />
          </div>
          <div>
            <p>Low / Out of Stock</p>
            <h2>
              {(summary.lowStock + summary.outOfStock).toLocaleString("en-IN")}
            </h2>
          </div>
        </div>

        <div className="product-stat-card">
          <div className="product-stat-icon">
            <ShoppingBag size={22} />
          </div>
          <div>
            <p>Inventory Value</p>
            <h2>₹{summary.totalValue.toLocaleString("en-IN")}</h2>
          </div>
        </div>
      </div>

      <section className="panel product-panel">
        <div className="product-toolbar">
          <div>
            <h2>Product List</h2>
            <p>View and manage all your inventory products.</p>
          </div>

          <div className="product-search">
            <Search size={18} />

            <input
              type="text"
              placeholder="Search products..."
              value={search}
              onChange={(e) => handleSearchChange(e.target.value)}
            />

            {search && (
              <button
                className="product-clear-search"
                onClick={() => handleSearchChange("")}
                aria-label="Clear search"
                type="button"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {pageError && <p className="product-error">{pageError}</p>}

        <div className="product-table-wrapper">
          <table className="product-table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>Price</th>
                <th>Quantity</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="product-empty">
                      <p>Loading products...</p>
                    </div>
                  </td>
                </tr>
              ) : products.length > 0 ? (
                products.map((product) => (
                  <tr key={product.sku}>
                    <td className="product-sku">{product.sku}</td>

                    <td>
                      <div className="product-name-cell">
                        <div className="product-row-icon">
                          <Package size={17} />
                        </div>
                        <strong>{product.name}</strong>
                      </div>
                    </td>

                    <td>
                      <span className="product-category">
                        {product.category}
                      </span>
                    </td>

                    <td className="product-price">
                      ₹{Number(product.price).toLocaleString("en-IN")}
                    </td>

                    <td>{product.stock}</td>

                    <td>{getStockStatus(product.stock)}</td>

                    <td>
                      <div className="product-actions">
                        <button
                          className="product-edit-btn"
                          onClick={() => openEditForm(product)}
                          title="Edit product"
                          aria-label={`Edit ${product.name}`}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="product-delete-btn"
                          onClick={() => handleDelete(product.sku)}
                          title="Delete product"
                          aria-label={`Delete ${product.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="product-empty">
                      <Package size={40} />
                      <h3>
                        {search
                          ? "No products found"
                          : "No products added yet"}
                      </h3>
                      <p>
                        {search
                          ? "Try searching with another product name or SKU."
                          : "Start building your inventory by adding your first product."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div
          className="product-pagination"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
            padding: "18px 20px",
            borderTop: "1px solid var(--border-color, #eeeeee)",
          }}
        >
          <p style={{ margin: 0 }}>
            Showing {firstItem}–{lastItem} of{" "}
            {pagination.totalItems} products
          </p>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
            }}
          >
            <button
              type="button"
              className="product-edit-btn"
              onClick={goToPreviousPage}
              disabled={page <= 1 || loading}
              aria-label="Previous page"
              title="Previous page"
            >
              <ChevronLeft size={18} />
            </button>

            <span>
              Page {pagination.totalItems === 0 ? 0 : pagination.page} of{" "}
              {pagination.totalPages}
            </span>

            <button
              type="button"
              className="product-edit-btn"
              onClick={goToNextPage}
              disabled={
                page >= pagination.totalPages || loading ||
                pagination.totalPages === 0
              }
              aria-label="Next page"
              title="Next page"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {showForm && (
        <div
          className="product-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeForm();
          }}
        >
          <div className="product-modal">
            <div className="product-modal-header">
              <div>
                <h2>
                  {editingSku ? "Edit Product" : "Add New Product"}
                </h2>
                <p>
                  {editingSku
                    ? "Update your product information."
                    : "Enter the details of your new product."}
                </p>
              </div>

              <button
                className="product-modal-close"
                onClick={closeForm}
                aria-label="Close form"
                type="button"
                disabled={saving}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="product-form-group">
                <label>
                  Product Name <span>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Wireless Mouse"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError("");
                  }}
                  autoFocus
                  required
                />
              </div>

              <div className="product-form-group">
                <label>
                  Category <span>*</span>
                </label>

                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setError("");
                  }}
                  required
                  disabled={categoriesLoading}
                >
                  <option value="">
                    {categoriesLoading
                      ? "Loading categories..."
                      : "Select a category"}
                  </option>

                  {categories.map((item) => (
                    <option key={item.id} value={item.name}>
                      {item.name}
                    </option>
                  ))}

                  {category &&
                    !categories.some((item) => item.name === category) && (
                      <option value={category}>{category}</option>
                    )}
                </select>

                <p className="product-field-hint">
                  Categories are loaded directly from your PostgreSQL database.
                </p>
              </div>

              <div className="product-form-row">
                <div className="product-form-group">
                  <label>
                    Price (₹) <span>*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="e.g. 599"
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      setError("");
                    }}
                    required
                  />
                </div>

                <div className="product-form-group">
                  <label>
                    Stock Quantity <span>*</span>
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 50"
                    value={stock}
                    onChange={(e) => {
                      setStock(e.target.value);
                      setError("");
                    }}
                    required
                  />
                </div>
              </div>

              {error && <p className="product-error">{error}</p>}

              <div className="product-form-actions">
                <button
                  type="button"
                  className="product-cancel-btn"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-btn"
                  disabled={saving || categoriesLoading || categories.length === 0}
                >
                  {saving
                    ? "Saving..."
                    : editingSku
                      ? "Save Changes"
                      : "Add Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
