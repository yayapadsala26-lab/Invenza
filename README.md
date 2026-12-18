
# Invenza — Inventory Management System

Invenza is a full-stack inventory management application built with React, TypeScript, Node.js, Express.js and PostgreSQL.

It provides product management, category management, supplier management, warehouse inventory, purchase orders, sales orders, stock tracking and inventory reports.

## Technologies

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Recharts
- Lucide React

### Backend
- Node.js
- Express.js
- TypeScript
- PostgreSQL
- node-postgres (`pg`)

## Project Structure

```text
Invenza/
├── client/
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
│   │       └── indexes.sql
│   └── src/
│       ├── config/
│       ├── routes/
│       ├── lib/
│       ├── middleware/
│       └── shared-types.ts
├── .gitignore
└── README.md
```

## Requirements

Install the following before setting up the project:

- Node.js
- PostgreSQL
- Git
- Visual Studio Code

## Installation

### 1. Clone the repository

```bash
git clone https://github.com/yayapadsala26-lab/Invenza.git
cd Invenza
```

### 2. Create the PostgreSQL database

Create an empty database named:

```sql
CREATE DATABASE invenza_db;
```

### 3. Create the database schema

Open pgAdmin:

1. Select the `invenza_db` database.
2. Open Query Tool.
3. Open `server/db/queries/schema.sql`.
4. Execute the complete SQL script.

**Important:** The schema script is intended for a fresh, empty database. Do not execute it over an existing populated database.

### 4. Insert sample data

To load demonstration records, execute:

```text
server/db/queries/seed.sql
```

This step is optional. Run it only once after creating the schema.

### 5. Configure backend environment variables

Inside the `server` directory, create a `.env` file.

Use the following structure:

```env
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRES_PASSWORD
DB_NAME=invenza_db
PORT=5000
```

Replace `YOUR_POSTGRES_PASSWORD` with your local PostgreSQL password.

Never commit your actual `.env` file to GitHub.

### 6. Install backend dependencies

Open a terminal:

```powershell
cd server
npm.cmd install
```

### 7. Install frontend dependencies

Open another terminal:

```powershell
cd client
npm.cmd install
```

### 8. Start the backend

From the `server` directory:

```powershell
npm.cmd run dev
```

Backend runs at:

```text
http://localhost:5000
```

### 9. Start the frontend

From the `client` directory:

```powershell
npm.cmd run dev
```

Open the local URL displayed by Vite, usually:

```text
http://localhost:5173
```

## Production Builds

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

Invenza uses PostgreSQL with plain SQL queries through the `pg` package. It does not use Prisma.

The database uses lowercase `snake_case` table and column names.

### Main Tables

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

### Database Views

- `v_low_stock`
- `v_stock_summary`

### Database Integrity

The database uses:

- Primary keys and foreign keys to maintain relationships.
- CHECK constraints to prevent invalid quantities, prices and statuses.
- NOT NULL constraints for required information.
- Unique constraints to prevent duplicate records.
- Indexes to support commonly used queries.
- Database views for reusable inventory summaries.

Stock is maintained by product and warehouse in the `stock` table. It is not duplicated in the `products` table.

### SQL Queries and Reports

Database scripts are maintained in:

```text
server/db/queries/
```

The directory contains:

- `schema.sql` — database table and view definitions.
- `seed.sql` — optional demonstration data.
- `indexes.sql` — database indexes.
- `migrations/` — changes for existing database structures.
- `reports/` — SQL queries used for inventory and business analysis.

## Main Features

- Dashboard and inventory summaries
- Product and category management
- Supplier management
- Warehouse management
- Warehouse-level inventory
- Purchase order management
- Sales order management
- Stock movement tracking
- Low-stock monitoring
- Inventory reports
- CSV report exports

## Important Notes

- The SQL schema is intended for a fresh database.
- Do not run the schema over an existing populated database.
- Use the appropriate migration scripts when updating an existing database.
- Sample data is optional.
- Database credentials must remain in the backend environment file.
- The frontend and backend must be configured to communicate with each other.
- The project uses PostgreSQL and plain SQL through `node-postgres`; Prisma is not required.

## Repository

GitHub:

https://github.com/yayapadsala26-lab/Invenza
