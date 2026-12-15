
export interface Product {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  reorderLevel: number;
}

export interface Supplier {
  id: number;
  name: string;
  email: string;
  city: string;
  contact: string;
}

export interface Category {
  id: number;
  name: string;
  description: string;
}

export interface Warehouse {
  id: number;
  name: string;
  city: string;
}

export interface StockMovement {
  id: number;
  product: string;
  warehouse: string;
  type: "IN" | "OUT" | "ADJUST";
  quantity: number;
  date: string;
}

export type PageName =
  | "Dashboard"
  | "Products"
  | "Purchase Orders"
  | "Suppliers"
  | "Warehouses"
  | "Stock";
