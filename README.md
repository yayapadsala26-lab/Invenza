# Invenza — Inventory Management System

Invenza is an inventory management system built using React, TypeScript, Node.js, Express.js, and PostgreSQL.

## Technologies Used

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
- pg (node-postgres)

## Project Structure

```text
Invenza/
├── client/
├── server/
│   └── src/
├── shared/
├── db/
│   └── queries/
│       ├── schema.sql
│       └── seed.sql
└── README.md
```

## Requirements

- Node.js
- PostgreSQL
- Git
- Visual Studio Code

## Installation

### 1. Clone the repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd Invenza
```

### 2. Install frontend dependencies

```powershell
cd client
npm.cmd install
```

### 3. Install backend dependencies

Open another terminal:

```powershell
cd server
npm.cmd install
```

### 4. Configure environment variables

Create a `.env` file inside the server folder.

Copy the structure from `.env.example` and update the PostgreSQL password.

Example:

```env
DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/invenza_db"
PORT=5000
```

Never upload your real `.env` file to GitHub.

### 5. Create the PostgreSQL database

Create a PostgreSQL database named:

```text
invenza_db
```

### 6. Execute the database schema

Open PostgreSQL pgAdmin, select `invenza_db`, open Query Tool, and execute the SQL in:

`db/queries/schema.sql`

### 7. Insert database seed data

Execute the SQL in:

`db/queries/seed.sql`

Only run the seed script if you want the supplied initial data.

### 8. Start the backend

```powershell
cd server
npm.cmd run dev
```

Backend:

`http://localhost:5000`

### 9. Start the frontend

Open another terminal:

```powershell
cd client
npm.cmd run dev
```

Open the local URL displayed by Vite, usually:

`http://localhost:5173`

## Production Build

Backend:

```powershell
cd server
npm.cmd run build
```

Frontend:

```powershell
cd client
npm.cmd run build
```

## Database

Invenza uses PostgreSQL with the `pg` package and SQL queries. Database structure is maintained through SQL scripts.

## Project Status

This repository contains the Invenza inventory management application. Installation, database setup, and build instructions are documented above. Verify them in the target environment before describing the project as fully tested.