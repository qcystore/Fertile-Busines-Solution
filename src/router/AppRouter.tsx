import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useQuote } from '../context/QuoteContext';
import { ROUTES, getProductPath, getAllProductsPath } from '../routes';

export interface RouteMatch {
  view: string;
  path: string;
  params: Record<string, string>;
  searchParams: URLSearchParams;
}

export function parsePath(pathname: string, search: string): RouteMatch {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const searchParams = new URLSearchParams(search);

  // Exact path matches
  if (cleanPath === '/' || cleanPath === '/catalog') {
    return { view: 'catalog', path: '/', params: {}, searchParams };
  }
  if (cleanPath === '/all-products' || cleanPath === '/products') {
    return { view: 'all-products', path: '/all-products', params: {}, searchParams };
  }
  if (cleanPath === '/bulk-portal') {
    return { view: 'bulk-portal', path: '/bulk-portal', params: {}, searchParams };
  }
  if (cleanPath === '/wholesale-apply') {
    return { view: 'wholesale-apply', path: '/wholesale-apply', params: {}, searchParams };
  }
  if (cleanPath === '/my-quotes') {
    return { view: 'my-quotes', path: '/my-quotes', params: {}, searchParams };
  }
  if (cleanPath === '/contact' || cleanPath === '/depot-contact') {
    return { view: 'depot-contact', path: '/contact', params: {}, searchParams };
  }
  if (cleanPath === '/login') {
    return { view: 'login', path: '/login', params: {}, searchParams };
  }
  if (cleanPath === '/auth') {
    return { view: 'auth', path: '/auth', params: {}, searchParams };
  }
  if (cleanPath === '/admin/console') {
    return { view: 'admin-console', path: '/admin/console', params: {}, searchParams };
  }
  if (cleanPath === '/admin') {
    // The old /admin page is retired: it now opens the admin console.
    return { view: 'admin-console', path: '/admin/console', params: {}, searchParams };
  }

  // Dynamic /product/:id match
  const productMatch = cleanPath.match(/^\/product\/([^/]+)$/);
  if (productMatch) {
    const id = decodeURIComponent(productMatch[1]);
    return { view: 'product', path: cleanPath, params: { id }, searchParams };
  }

  return { view: 'not-found', path: cleanPath, params: {}, searchParams };
}

export function getViewPath(view: string, productId?: string, category?: string): string {
  switch (view) {
    case 'catalog':
      return ROUTES.HOME;
    case 'all-products':
      return getAllProductsPath(category);
    case 'product':
      return productId ? getProductPath(productId) : ROUTES.ALL_PRODUCTS;
    case 'bulk-portal':
      return ROUTES.BULK_PORTAL;
    case 'wholesale-apply':
      return ROUTES.WHOLESALE_APPLY;
    case 'my-quotes':
      return ROUTES.MY_QUOTES;
    case 'depot-contact':
      return ROUTES.DEPOT_CONTACT;
    case 'login':
      return ROUTES.LOGIN;
    case 'auth':
      return ROUTES.AUTH;
    case 'admin':
      return ROUTES.ADMIN;
    default:
      return ROUTES.HOME;
  }
}
