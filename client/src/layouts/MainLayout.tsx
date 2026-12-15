
import type { ReactNode } from "react";
import type { PageName } from "../types";

import Navbar from "../components/navbar";
import Sidebar from "../components/Sidebar";

interface MainLayoutProps {
  children: ReactNode;
  activePage: PageName;
  setActivePage: (page: PageName) => void;
}

export default function MainLayout({
  children,
  activePage,
  setActivePage,
}: MainLayoutProps) {
  return (
    <div className="app-shell">
      <Navbar />

      <div className="main-layout">
        <Sidebar
          activePage={activePage}
          setActivePage={setActivePage}
        />

        <main className="content">
          <div className="content-inner">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}