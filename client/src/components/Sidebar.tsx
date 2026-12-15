
import {
  LayoutDashboard,
  Package,
  ShoppingCart,
  ClipboardList,
  Truck,
  Warehouse,
  Boxes,
  ChartNoAxesCombined,
  Leaf,
} from "lucide-react";

import type { PageName } from "../types";

interface SidebarProps {
  activePage: PageName;
  setActivePage: (page: PageName) => void;
}

const menuItems: {
  name: PageName;
  icon: React.ElementType;
}[] = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Products", icon: Package },
  { name: "Purchase Orders", icon: ShoppingCart },
  { name: "Sales Orders", icon: ClipboardList },
  { name: "Suppliers", icon: Truck },
  { name: "Warehouses", icon: Warehouse },
  { name: "Stock", icon: Boxes },
  { name: "Reports & Analysis", icon: ChartNoAxesCombined },
];

export default function Sidebar({
  activePage,
  setActivePage,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-heading">
        <div className="sidebar-logo">
          <Leaf size={20} />
        </div>

        <div>
          <h3>Invenza</h3>
          <span>Inventory workspace</span>
        </div>
      </div>

      <p className="menu-label">MAIN MENU</p>

      <nav className="sidebar-menu" aria-label="Main navigation">
        {menuItems.map(({ name, icon: Icon }) => {
          const isActive = activePage === name;

          return (
            <button
              key={name}
              type="button"
              className={`menu-item ${isActive ? "active" : ""}`}
              onClick={() => setActivePage(name)}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={19} strokeWidth={1.8} />
              <span>{name}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="profile-avatar">A</div>

        <div className="sidebar-user-info">
          <strong>Administrator</strong>
          <small>Invenza Workspace</small>
        </div>
      </div>
    </aside>
  );
}
