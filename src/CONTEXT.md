# src/
Routes are in `routes.ts`, `router/AppRouter.tsx` and `App.tsx`.
`pages/` are thin wrappers; the real UI is mostly in `components/`.

## Read for each job
| Job | Files |
|---|---|
| Catalogue | `components/AllProductsPage.tsx`, `ProductCatalog.tsx`, `ProductCard.tsx`, `lib/categoryTags.ts` |
| Product page | `components/ProductPage.tsx`, `ProductDetailModal.tsx` |
| Cart, quotes | `context/QuoteContext.tsx`, `components/CartDrawer.tsx`, `MyQuotesDashboard.tsx` |
| Orders, WhatsApp | `lib/orderStatus.ts`, `orderWhatsApp.ts` |
| Bulk and wholesale | `components/BulkOrderPortal.tsx`, `WholesaleApplyForm.tsx` |
| Sign-in | `pages/LoginPage.tsx` |
| Admin, product import | `admin-console/AdminConsole.tsx`, `lib/csvParser.ts` |
| Data access | `lib/supabase.ts` |
| Images | `lib/cloudinary.ts`, `imageCache.ts`, `components/ProductImage.tsx` |
| SEO, header, footer | `components/SEOHead.tsx`, `Navbar.tsx`, `Footer.tsx` |

## Skip
`components/skeletons/` unless fixing loading states; `data/products.ts` (placeholders).
