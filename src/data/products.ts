import { Product } from '../types';

export const CATEGORIES = [
  'All Categories',
  'Accessories & Consumables',
  'Construction Equipment',
  'Garden & Outdoor Tools',
  'General Hardware & Tools',
  'Hand Tools',
  'Lighting & Flashlights',
  'Measuring & Layout Tools',
  'Power Tools & Cordless',
  'Storage & Jobsite Equipment',
  'Welding & Safety',
] as const;

/**
 * Production catalog dataset:
 * Initialized as empty so no hardcoded mock or demo products appear in the storefront.
 * Products are populated dynamically from your Supabase database.
 */
export const PRODUCTS: Product[] = [];
export const SAMPLE_PRODUCTS: Product[] = [];
