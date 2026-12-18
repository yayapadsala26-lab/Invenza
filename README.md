
# Invenza — Inventory Management System

Invenza is a full-stack inventory management application built with React, TypeScript, Node.js, Express and PostgreSQL.

It supports product and category management, suppliers, customers, warehouses, stock movements, purchase orders, sales orders and inventory reports.

## Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Recharts
- Lucide React
- CSS

### Backend
- Node.js
- Express
- TypeScript
- PostgreSQL
- node-postgres (`pg`)

The backend uses parameterized SQL queries through `pg`. Prisma is not used.

## Project Structure

```text
Invenza/
├── client/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── layouts/
│       ├── pages/
│       ├── services/
│       └── types/
├── server/
│   ├── db/
│   │   └── queries/
│   │       ├── migrations/
│   │       ├── reports/
│   │       ├── schema.sql
│   │       ├── seed.sql
│   │       ├── indexes.sql
│   │       └── transaction_demo.sql
│   └── src/
│       ├── config/
│       ├── lib/
│       └── routes/
├── .gitignore
└── README.md
```

## Requirements

Install:
- Node.js
- PostgreSQL
- Git
- Visual Studio Code (recommended)

## Setup from a Fresh Clone

### 1. Clone the repository

```powershell
git clone https://github.com/yayapadsala26-lab/Invenza.git
cd Invenza
```

### 2. Create an empty PostgreSQL database

In pgAdmin, create a database named:

```text
invenza_db
```

Alternatively, run this command in PostgreSQL:

```sql
CREATE DATABASE invenza_db;
```

### 3. Create the database schema

Open pgAdmin and select the new `invenza_db` database.

Open Query Tool and execute:

```text
server/db/queries/schema.sql
```

This creates the tables, relationships, constraints, indexes and views.

**Important:** `schema.sql` is for a fresh, empty database only. Never run it over an existing populated database.

### 4. Insert demonstration data

Execute:

```text
server/db/queries/seed.sql
```

This creates sample categories, supplier, warehouse, product, supplier relationship, opening stock and a purchase order.

The seed script is designed to avoid inserting duplicate demonstration records when run again.

### 5. Configure the backend

Create a file named `.env` inside the `server` folder.

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRES_PASSWORD
DB_NAME=invenza_db
PORT=5000
```

Replace the password with your own PostgreSQL password.

Do not upload `.env` to GitHub.

### 6. Install backend dependencies

```powershell
cd server
npm.cmd install
```

### 7. Install frontend dependencies

Open a second terminal:

```powershell
cd client
npm.cmd install
```

### 8. Start the backend

From the `server` directory:

```powershell
npm.cmd run dev
```

Backend address:

```text
http://localhost:5000
```

Health check:

```text
http://localhost:5000/api/health
```

### 9. Start the frontend

From the `client` directory:

```powershell
npm.cmd run dev
```

Open the Vite URL, normally:

```text
http://localhost:5173
```

## Build the Project

### Backend

```powershell
cd server
npm.cmd run build
```

### Frontend

```powershell
cd client
npm.cmd run build
```

## Database Design

The database uses lowercase `snake_case` names.

### Main tables

- `categories`
- `customers`
- `suppliers`
- `warehouses`
- `products`
- `product_suppliers`
- `stock`
- `stock_movements`
- `purchase_orders`
- `purchase_order_items`
- `sales_orders`
- `sales_order_items`

### Views

- `v_low_stock`
- `v_stock_summary`

### Integrity and relationships

- Primary keys uniquely identify records.
- Foreign keys maintain relationships between tables.
- CHECK constraints prevent invalid prices, quantities and stock values.
- NOT NULL constraints enforce required fields.
- UNIQUE constraints prevent duplicate SKUs and other unique records.
- Indexes support frequently used lookups.

Stock quantities are stored in `stock`, with one record per product and warehouse. The `products` table does not store a duplicate stock total.

### SQL files

- `schema.sql` — creates the database structure for a fresh database.
- `seed.sql` — inserts demonstration data.
- `indexes.sql` — additional performance indexes.
- `migrations/` — updates an existing database.
- `reports/` — SQL reports for inventory and business analysis.
- `transaction_demo.sql` — transaction demonstration.

For an existing database, use the appropriate migration instead of executing the fresh schema.

## Main Features

- Dashboard and inventory summaries
- Product management
- Category management
- Supplier management
- Warehouse management
- Warehouse-level inventory
- Purchase order management
- Sales order management
- Stock movement history
- Low-stock monitoring
- Inventory reports
- CSV exports

## Security Notes

- Database credentials are stored in the backend `.env` file.
- SQL queries use parameterized values.
- Environment files and generated dependencies should not be committed.
- Database schema changes should be applied through versioned migrations.

## Repository

https://github.com/yayapadsala26-lab/Invenza
