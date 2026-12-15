
import { useEffect, useState, type FormEvent } from "react";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Truck,
  Users,
  MapPin,
  Mail,
} from "lucide-react";

interface Supplier {
  id: number;
  name: string;
  email: string;
  city: string;
}

const API_URL = "http://localhost:5000/api/suppliers";

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Load suppliers from PostgreSQL
  const loadSuppliers = async () => {
    try {
      setLoading(true);
      setPageError("");

      const response = await fetch(API_URL);

      if (!response.ok) {
        throw new Error("Could not load suppliers.");
      }

      const data = await response.json();

      setSuppliers(
        data.map((supplier: Supplier) => ({
          ...supplier,
          email: supplier.email ?? "",
          city: supplier.city ?? "",
        }))
      );
    } catch (err) {
      console.error(err);
      setPageError(
        "Unable to load suppliers. Please check that your backend is running."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSuppliers();
  }, []);

  const filteredSuppliers = suppliers.filter((supplier) =>
    `${supplier.id} ${supplier.name} ${supplier.email} ${supplier.city}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const uniqueCities = new Set(
    suppliers.map((supplier) => supplier.city.toLowerCase())
  ).size;

  const openAddForm = () => {
    setEditingId(null);
    setName("");
    setEmail("");
    setCity("");
    setError("");
    setShowForm(true);
  };

  const openEditForm = (supplier: Supplier) => {
    setEditingId(supplier.id);
    setName(supplier.name);
    setEmail(supplier.email);
    setCity(supplier.city);
    setError("");
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setName("");
    setEmail("");
    setCity("");
    setError("");
  };

  // Add or update supplier in PostgreSQL
  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError("");

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedCity = city.trim();

    if (!trimmedName || !trimmedEmail || !trimmedCity) {
      setError("Please fill in all required fields.");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(trimmedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    const duplicateEmail = suppliers.some(
      (supplier) =>
        supplier.email.toLowerCase() === trimmedEmail &&
        supplier.id !== editingId
    );

    if (duplicateEmail) {
      setError("A supplier with this email already exists.");
      return;
    }

    try {
      setSaving(true);

      const isEditing = editingId !== null;

      const response = await fetch(
        isEditing ? `${API_URL}/${editingId}` : API_URL,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: trimmedName,
            email: trimmedEmail,
            city: trimmedCity,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to save supplier.");
      }

      await loadSuppliers();
      closeForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setSaving(false);
    }
  };

  // Delete supplier from PostgreSQL
  const handleDelete = async (id: number) => {
    const confirmed = window.confirm(
      "Are you sure you want to delete this supplier?"
    );

    if (!confirmed) return;

    try {
      setPageError("");

      const response = await fetch(`${API_URL}/${id}`, {
        method: "DELETE",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to delete supplier.");
      }

      await loadSuppliers();
    } catch (err) {
      setPageError(
        err instanceof Error ? err.message : "Could not delete supplier."
      );
    }
  };

  return (
    <div className="suppliers-page">
      <div className="page-heading">
        <div>
          <h1>Suppliers</h1>
          <p>Manage your supplier information and contacts.</p>
        </div>

        <button className="primary-btn" onClick={openAddForm}>
          <Plus size={18} />
          Add Supplier
        </button>
      </div>

      <div className="supplier-stats">
        <div className="supplier-stat-card">
          <div className="supplier-stat-icon">
            <Truck size={22} />
          </div>
          <div>
            <p>Total Suppliers</p>
            <h2>{suppliers.length}</h2>
          </div>
        </div>

        <div className="supplier-stat-card">
          <div className="supplier-stat-icon">
            <MapPin size={22} />
          </div>
          <div>
            <p>Supplier Cities</p>
            <h2>{uniqueCities}</h2>
          </div>
        </div>

        <div className="supplier-stat-card">
          <div className="supplier-stat-icon">
            <Users size={22} />
          </div>
          <div>
            <p>Matching Suppliers</p>
            <h2>{filteredSuppliers.length}</h2>
          </div>
        </div>
      </div>

      <section className="panel supplier-panel">
        <div className="supplier-toolbar">
          <div>
            <h2>Supplier List</h2>
            <p>View, edit and manage your suppliers.</p>
          </div>

          <div className="supplier-search">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search suppliers..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {search && (
              <button
                className="supplier-clear-search"
                onClick={() => setSearch("")}
                aria-label="Clear search"
              >
                <X size={16} />
              </button>
            )}
          </div>
        </div>

        {pageError && (
          <p className="supplier-error">{pageError}</p>
        )}

        <div className="supplier-table-wrapper">
          <table className="supplier-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Supplier Name</th>
                <th>Email Address</th>
                <th>City</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>
                    <div className="supplier-empty">
                      <p>Loading suppliers...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredSuppliers.length > 0 ? (
                filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id}>
                    <td className="supplier-id">
                      #{String(supplier.id).padStart(3, "0")}
                    </td>

                    <td>
                      <div className="supplier-name-cell">
                        <div className="supplier-row-icon">
                          <Truck size={17} />
                        </div>
                        <strong>{supplier.name}</strong>
                      </div>
                    </td>

                    <td>
                      <div className="supplier-email-cell">
                        <Mail size={15} />
                        {supplier.email}
                      </div>
                    </td>

                    <td>
                      <span className="supplier-city">
                        <MapPin size={14} />
                        {supplier.city}
                      </span>
                    </td>

                    <td>
                      <div className="supplier-actions">
                        <button
                          className="supplier-edit-btn"
                          onClick={() => openEditForm(supplier)}
                          title="Edit supplier"
                          aria-label={`Edit ${supplier.name}`}
                        >
                          <Pencil size={16} />
                        </button>

                        <button
                          className="supplier-delete-btn"
                          onClick={() => handleDelete(supplier.id)}
                          title="Delete supplier"
                          aria-label={`Delete ${supplier.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="supplier-empty">
                      <Truck size={40} />
                      <h3>
                        {search
                          ? "No suppliers found"
                          : "No suppliers added yet"}
                      </h3>
                      <p>
                        {search
                          ? "Try searching with another name, email or city."
                          : "Start managing your suppliers by adding your first supplier."}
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
          className="supplier-modal-overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeForm();
          }}
        >
          <div className="supplier-modal">
            <div className="supplier-modal-header">
              <div>
                <h2>
                  {editingId !== null
                    ? "Edit Supplier"
                    : "Add New Supplier"}
                </h2>
                <p>
                  {editingId !== null
                    ? "Update supplier contact information."
                    : "Enter the details of your new supplier."}
                </p>
              </div>

              <button
                className="supplier-modal-close"
                onClick={closeForm}
                aria-label="Close form"
                type="button"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="supplier-form-group">
                <label>
                  Supplier Name <span>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tech Solutions"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError("");
                  }}
                  autoFocus
                  required
                />
              </div>

              <div className="supplier-form-group">
                <label>
                  Email Address <span>*</span>
                </label>
                <input
                  type="email"
                  placeholder="e.g. supplier@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError("");
                  }}
                  required
                />
              </div>

              <div className="supplier-form-group">
                <label>
                  City <span>*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Surat"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setError("");
                  }}
                  required
                />
              </div>

              {error && (
                <p className="supplier-error">{error}</p>
              )}

              <div className="supplier-form-actions">
                <button
                  type="button"
                  className="supplier-cancel-btn"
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
                      : "Add Supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}