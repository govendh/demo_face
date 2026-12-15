# Hardware Shop Billing & Inventory Management System

A modular JavaScript MERN application built for two-counter hardware retail operations with transactional billing, atomic stock protection, 18% GST calculation, historical invoice snapshots, returns, restocking, low-stock alerts, and live sales analytics.

## Tech Stack

- **Frontend**: React, Vite, JavaScript (`.js`/`.jsx`), React Router DOM, Native CSS
- **Backend**: Node.js, Express.js (JavaScript ESM), REST APIs
- **Database**: MongoDB Atlas + Mongoose (2 primary collections: `products` and `bills`, including the in-collection sequential counter document)

## Setup & Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your MongoDB Atlas replica-set URI:
   ```env
   MONGODB_URI="mongodb+srv://<user>:<password>@<cluster>.mongodb.net/hardware-shop?retryWrites=true&w=majority"
   PORT=3000
   GST_RATE=18
   CURRENCY_CODE=INR
   CURRENCY_SYMBOL=₹
   ```
   > **Note:** MongoDB multi-document transactions require a replica set (MongoDB Atlas provides this by default). If `MONGODB_URI` is not set, the server falls back to a local atomic persistent JSON store in `.data/hardware-shop.json` so you can test all 16 features immediately.
3. Start development server (Express API + Vite React on port `3000`):
   ```bash
   npm run dev
   ```
4. Build and run in production:
   ```bash
   npm run build
   npm start
   ```
5. Run automated tests (14 suites covering all 19 scenarios):
   ```bash
   npm test
   ```

## REST API Endpoints

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Server health, storage mode, and GST/currency config |
| `GET` | `/api/products` | List/search products (`?search=`, `?lowStock=true`, `?limit=`) |
| `GET` | `/api/products/low-stock` | Low-stock report (strict `stock < 10`) |
| `POST` | `/api/products` | Create product (validates non-negative price & stock) |
| `PATCH` | `/api/products/:id` | Update product details/price (never alters historical bills) |
| `PATCH` | `/api/products/:id/stock` | Atomically restock product (positive quantities only) |
| `POST` | `/api/bills` | Transactional multi-item billing with 18% GST & gapless `INV-XXXX` |
| `GET` | `/api/bills` | Paginated newest-first bill history (`?page=`, `?limit=`, `?status=`) |
| `GET` | `/api/bills/:id` | Single bill details with historical snapshots & return history |
| `POST` | `/api/bills/:id/returns` | Transactional full or partial return with atomic stock restoration |
| `GET` | `/api/analytics/today` | Today's net sales aggregation (accounting for returns) |
| `GET` | `/api/analytics/best-sellers` | Current month's net best sellers aggregation |
