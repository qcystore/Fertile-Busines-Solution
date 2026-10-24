import { Product } from '../types';

export const CATEGORIES = [
  'All Categories',
  'Generators & Site Power',
  'Water Pumps & Irrigation',
  'Drainage & Submersible Pumps',
  'Pressure Washers & Cleaning',
  'Air Compressors & Pneumatics',
] as const;

/**
 * Production catalog dataset:
 * Initialized as empty so no hardcoded mock or demo products appear in the storefront.
 * Products are populated dynamically from your Supabase database.
 */
export const PRODUCTS: Product[] = [];
export const SAMPLE_PRODUCTS: Product[] = [];
