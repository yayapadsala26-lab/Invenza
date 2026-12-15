
import {
  Search,
  Bell,
  ChevronDown,
  Leaf,
} from "lucide-react";

export default function Navbar() {
  return (
    <header className="navbar">
      <div className="navbar-brand">
        <div className="brand-icon">
          <Leaf size={25} />
        </div>

        <div className="brand-info">
          <h2>INVENZA</h2>
          <span>Inventory Management System</span>
        </div>
      </div>

      <div className="navbar-search">
        <Search size={18} />
        <input
          type="text"
          placeholder="Search products, suppliers..."
          aria-label="Search inventory"
        />
        <span className="search-shortcut">⌘ K</span>
      </div>

      <div className="navbar-actions">
        <button
          type="button"
          className="navbar-icon-button"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell size={20} />
          <span className="notification-dot"></span>
        </button>

        <div className="navbar-divider"></div>

        <button
          type="button"
          className="profile-button"
        >
          <div className="profile-avatar">A</div>

          <div className="profile-info">
            <strong>Administrator</strong>
            <span>Workspace Admin</span>
          </div>

          <ChevronDown size={16} />
        </button>
      </div>
    </header>
  );
}
