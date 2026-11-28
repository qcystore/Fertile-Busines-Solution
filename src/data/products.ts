import { Product } from '../types';

/**
 * Production catalog placeholders:
 * Zero hardcoded demo categories or demo products.
 * Categories, subcategories, and products are loaded dynamically from Supabase.
 */
export const CATEGORIES = ['All Categories'] as const;
export const PRODUCTS: Product[] = [];
