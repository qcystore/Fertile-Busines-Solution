export const ROUTES = {
  HOME: '/',
  ALL_PRODUCTS: '/all-products',
  PRODUCTS: '/products',
  PRODUCT: '/product/:id',
  BULK_PORTAL: '/bulk-portal',
  WHOLESALE_APPLY: '/wholesale-apply',
  MY_QUOTES: '/my-quotes',
  DEPOT_CONTACT: '/contact',
  DEPOT_CONTACT_ALT: '/depot-contact',
  AUTH: '/auth',
  LOGIN: '/login',
  ADMIN: '/admin/console',
} as const;

export type RoutePath = typeof ROUTES[keyof typeof ROUTES];

export function getProductPath(id: string): string {
  return `/product/${encodeURIComponent(id)}`;
}

export function getAllProductsPath(category?: string): string {
  if (category && category !== 'All Categories' && category !== 'All') {
    return `/all-products?category=${encodeURIComponent(category)}`;
  }
  return '/all-products';
}
