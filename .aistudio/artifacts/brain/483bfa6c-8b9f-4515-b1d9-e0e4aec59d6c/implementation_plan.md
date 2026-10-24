# Implementation Plan - Fertile Industrial Catalog, Cloudinary & Admin Dashboard

## 1. Overview & Architecture
This plan outlines the implementation of:
1. **Cloudinary Image Hosting & Uploads**: Integration of Cloudinary upload widget and URL handlers for product image assets.
2. **Full Admin Dashboard**: Management interface for products (CRUD, batch CSV/Excel import capable of handling 4,000+ products), user roles, wholesale verification, and quote requests.
3. **Server-Side Pagination & High-Performance Querying**: Supabase range queries (`.range()`), server-side search (`ilike`), and category filtering to ensure the 4,000-product catalog runs instantly without client-side lag.

---

## 2. Proposed Changes

### A. Cloudinary Image Management & Upload Widget (`src/lib/cloudinary.ts` & Admin Components)
- Add Cloudinary helper utility and configuration support (Cloud Name, upload preset).
- Create an image upload component for the Admin Dashboard allowing drag-and-drop or file selection with direct upload to Cloudinary.

### B. Admin Dashboard Enhancements (`src/pages/AdminPage.tsx` & components)
- **Product Management Table**: Server-side paginated list of products with search, sorting, stock status, pricing, and delete/edit actions.
- **Product Editor Modal**: Form to create or update products with Cloudinary image selection.
- **CSV / Excel Batch Importer**: Feature to upload spreadsheet files containing up to 4,000 products, parsing them client-side and batch inserting into Supabase with error handling.
- **User & Wholesale Verification Management**: Tab to view user profiles, toggle contractor/wholesale verification, and assign roles.
- **Quote Requests Manager**: Tab to review, assign engineers, and update quote statuses.

### C. Server-Side Pagination & Catalog Performance (`src/context/QuoteContext.tsx` or Catalog hooks)
- Update product fetching functions to accept `page`, `pageSize`, `searchQuery`, and `categoryFilter`.
- Execute optimized Supabase queries with `.range()`, `.ilike()`, and `.order()`.

---

## 3. Verification Plan

### Automated & Build Verification
- Run `compile_applet` to verify TypeScript compilation and zero build errors.
- Run `lint_applet` to verify no lint errors or missing imports.

### Manual Verification
- Verify Admin Dashboard loads correctly and displays paginated products.
- Test CSV / Excel batch import tool with sample data.
- Test Cloudinary image upload widget integration.
- Test catalog pagination, search, and filtering with mock large dataset.
