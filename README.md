# Invenza – Inventory Management System

Invenza is a web-based Inventory Management System designed to help businesses manage products, suppliers, warehouses, purchase orders, sales orders, and stock efficiently.

It provides a centralized dashboard and reporting system to make inventory tracking and business operations easier.

## 1. Project Overview

**Project Name:** Invenza  
**Project Type:** Inventory Management System  
**Architecture:** Full-stack web application

### Main Features

- Dashboard with inventory statistics and summaries.
- Product management.
- Purchase order management.
- Sales order management.
- Supplier management.
- Warehouse management.
- Stock tracking and monitoring.
- Reports and Analysis.

## 2. Modules

| Module | Description |
|---|---|
| Dashboard | Displays important inventory information. |
| Products | Manages product information and pricing. |
| Purchase Orders | Manages orders placed with suppliers. |
| Sales Orders | Manages customer sales orders. |
| Suppliers | Stores and manages supplier information. |
| Warehouses | Manages warehouse information. |
| Stock | Tracks available inventory quantities. |
| Reports & Analysis | Displays six inventory and business reports. |

### Reports & Analysis

The application includes six reports:

1. Stock Value Report
2. Top-Selling Products Report
3. Slow-Moving Products Report
4. Supplier Comparison Report
5. Purchases vs Sales Report
6. Low-Stock Report

## 3. Technologies Used

### Frontend
- React
- TypeScript
- Vite
- React Router DOM
- Tailwind CSS
- Recharts
- Lucide React

### Backend
- Node.js
- Express.js
- TypeScript
- PostgreSQL
- Prisma ORM
- PostgreSQL `pg` driver

### Development Tools
- Visual Studio Code
- npm
- Git

## 4. Project Folder Structure

```text
invenza/
│
├── client/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   ├── index.css
│   │   └── main.tsx
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── generated/
│   │   ├── lib/
│   │   ├── routes/
│   │   └── index.ts
│   ├── prisma/
│   │   └── schema.prisma
│   ├── .env
│   └── package.json
│
└── README.md
```

## 5. Installation and Setup

### Prerequisites

Install the following before running the project:

- Node.js
- PostgreSQL
- Visual Studio Code

### Step 1: Clone or Download the Project

Open the project folder in Visual Studio Code.

### Step 2: Install Frontend Dependencies

Open a terminal:

```powershell
cd client
npm.cmd install
```

### Step 3: Install Backend Dependencies

Open another terminal:

```powershell
cd server
npm.cmd install
```

### Step 4: Configure the Database

Create a PostgreSQL database.

Create a `.env` file inside the `server` folder and configure your database connection:

```env
DATABASE_URL="your_postgresql_connection_string"
```

Replace the placeholder with your actual PostgreSQL connection string.

Do not share your `.env` file or upload database passwords to GitHub.

### Step 5: Start the Backend

In the backend terminal:

```powershell
cd server
npm.cmd run dev
```

The backend runs on:

`http://localhost:5000`

### Step 6: Start the Frontend

In another terminal:

```powershell
cd client
npm.cmd run dev
```

Open the local URL displayed by Vite, usually:

`http://localhost:5173`

## 6. Production Build

### Frontend Build

```powershell
cd client
npm.cmd run build
```

### Backend Build

```powershell
cd server
npm.cmd run build
```

Both production builds have been tested successfully.

## 7. API Endpoints

The backend provides REST API endpoints for the application modules.

### Main API Routes

| Module | Endpoint |
|---|---|
| Suppliers | `/api/suppliers` |
| Products | `/api/products` |
| Purchase Orders | `/api/purchase-orders` |
| Sales Orders | `/api/sales-orders` |
| Warehouses | `/api/warehouses` |
| Stock | `/api/stock` |
| Reports | `/api/reports` |
| Health Check | `/api/health` |

### Reports API

- `/api/reports/stock-value`
- `/api/reports/top-products`
- `/api/reports/slow-moving`
- `/api/reports/supplier-comparison`
- `/api/reports/purchases-vs-sales`
- `/api/reports/low-stock`

## 8. Project Objectives

The main objectives of Invenza are:

- Simplify inventory management.
- Maintain accurate product and stock records.
- Organize suppliers and warehouses.
- Track purchase and sales orders.
- Identify low-stock products.
- Generate useful business reports.
- Improve inventory monitoring and decision-making.

## 9. Project Status

**Development Status:** Completed and tested.

- Frontend production build: Successful.
- Backend production build: Successful.
- Application modules: Tested.
- Reports and Analysis: All six reports working.

---

**Invenza – Smart Inventory Management Made Simple.**