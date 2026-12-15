
import { useState } from "react";
import type { PageName } from "./types";

import MainLayout from "./layouts/MainLayout";

import Dashboard from "./pages/Dashboard";
import Products from "./pages/Products";
import PurchaseOrders from "./pages/PurchaseOrders";
import SalesOrders from "./pages/SalesOrders";
import Suppliers from "./pages/Suppliers";
import Warehouses from "./pages/Warehouses";
import Stock from "./pages/Stock";
import Reports from "./pages/Reports";

function App() {
  const [activePage, setActivePage] =
    useState<PageName>("Dashboard");

  const renderPage = () => {
    switch (activePage) {
      case "Dashboard":
        return <Dashboard />;

      case "Products":
        return <Products />;

      case "Purchase Orders":
        return <PurchaseOrders />;

      case "Sales Orders":
        return <SalesOrders />;

      case "Suppliers":
        return <Suppliers />;

      case "Warehouses":
        return <Warehouses />;

      case "Stock":
        return <Stock />;

      case "Reports & Analysis":
        return <Reports />;

      default:
        return <Dashboard />;
    }
  };

  return (
    <MainLayout
      activePage={activePage}
      setActivePage={setActivePage}
    >
      {renderPage()}
    </MainLayout>
  );
}

export default App;
