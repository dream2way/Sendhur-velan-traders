# Sendhur-velan-traders

E-commerce storefront and operations control room for **Sendhur Velan Traders** — handcrafted luxury mattresses, orthopedic sleep systems, and ergonomic pillows.

- **Live Hosting:** https://senthurvelantraders.com (and https://www.senthurvelantraders.com)
- **Tech Stack:** Next.js (App Router, static export), React, TypeScript, Zustand, React Hook Form + Zod, Firebase (Authentication, Cloud Firestore, Hosting)

## Features

- **Storefront (`/`, `/catalog`, `/products/[slug]`, `/compare`):** Multi-category mattress filtering, live search, wishlist, side-by-side comparison, dynamic variant pricing/SKUs, custom bespoke inch dimensions, 6-digit Indian PIN delivery & COD eligibility check, category-accurate material specifications, and customer reviews.
- **Customer Portal (`/login`, `/register`, `/account`, `/orders/track`):** Email/Password and Google Sign-In, saved delivery addresses, order history, GST tax invoice HTML download, self-serve order cancellation, 100-night trial return/exchange requests, plus a Sleep Concierge modal and floating WhatsApp enquiry bot.
- **Admin Control Room (`/admin/*`):** Role-gated workspace for managing products, variant SKU/price overrides, orders, trial returns, customers, enquiries, subscribers, coupons, reviews, and live store settings synced with Cloud Firestore.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment configuration and fill in your Firebase Web App credentials:
   ```bash
   cp .env.example .env.local
   ```
3. Run the development server:
   ```bash
   npm run dev
   ```
4. Build static export (`out/`):
   ```bash
   npm run build
   ```
