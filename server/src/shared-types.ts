
export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface Pagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  categoryId: number | null;
  stock: number;
  reorderLevel: number;
  price: number;
}

export interface Supplier {
  id: number;
  name: string;
  email: string;
  phone?: string;
  city?: string;
}

export interface Warehouse {
  id: number;
  name: string;
  city: string;
}

export interface PurchaseOrder {
  id: number;
  supplierId: number;
  orderDate: string;
  status: string;
  total: number;
}

export interface SalesOrder {
  id: number;
  orderDate: string;
  status: string;
  total: number;
}

export interface StockItem {
  id: number;
  productId: number;
  warehouseId: number;
  quantity: number;
}

export interface Category {
  id: number;
  name: string;
}

export type OrderStatus =
  | "Pending"
  | "Ordered"
  | "Received"
  | "Completed"
  | "Cancelled";

export type Priority = "Low" | "Medium" | "High";

export interface ProductListRow {
  id: number;
  sku: string;
  name: string;
  category: string;
  price: number | string;
  stock: number | string;
}

export interface ProductSummaryRow {
  total_products: number;
  total_stock: number;
  low_stock: number;
  out_of_stock: number;
  total_value: number | string;
}

export interface ProductMutationRow {
  id: number;
  sku: string;
  name: string;
  price: number | string;
  panelStock: number | string;
}

export interface ProductInput {
  sku?: unknown;
  name?: unknown;
  category?: unknown;
  price?: unknown;
  stock?: unknown;
}

export interface ProductDependencyRow {
  stock_items: number | string;
  movements: number | string;
  purchases: number | string;
  sales: number | string;
}
export interface PurchaseOrderInput {
  supplierId: number;
  warehouseId: number;
  productSku: string;
  quantity: number;
  unitPrice: number;
  orderDate: string;
  expectedDate: string;
  status?: OrderStatus;
  notes?: string;
}

export interface SalesOrderItemInput {
  productSku: string;
  quantity: number;
  unitPrice?: number;
}

export interface SalesOrderInput {
  customerName: string;
  customerEmail?: string;
  warehouseId: number;
  notes?: string;
  items: SalesOrderItemInput[];
}

export interface WarehouseInventory {
  productId: number;
  productSku: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}