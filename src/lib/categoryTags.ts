import { ProductCategoryAssignment } from '../types';

export const MCAT_DELIMITER = '||~mcat~||';

export function slugifyCategoryPart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function normalizePrimarySubcategory(primaryCategory: string, rawSub?: string): string {
  const cleanSub = (rawSub || '').trim();
  if (!cleanSub) return '';
  if (primaryCategory && cleanSub.toLowerCase() === primaryCategory.trim().toLowerCase()) {
    return '';
  }
  return cleanSub;
}

/**
 * Parses a raw `products.subcategory` database value into:
 *  - `subcategory`: the clean primary subcategory name (or '' for Main Category Only)
 *  - `additionalCategories`: extra main-category / subcategory assignments encoded after `||~mcat~||`
 */
export function parseProductSubcategoryField(
  rawValue: unknown,
  primaryCategory = ''
): {
  subcategory: string;
  additionalCategories: ProductCategoryAssignment[];
} {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return { subcategory: '', additionalCategories: [] };
  }

  const delimIdx = rawValue.indexOf(MCAT_DELIMITER);
  const rawPrimary = delimIdx === -1 ? rawValue : rawValue.slice(0, delimIdx);
  const primarySub = normalizePrimarySubcategory(primaryCategory, rawPrimary);

  if (delimIdx === -1) {
    return { subcategory: primarySub, additionalCategories: [] };
  }

  const encodedTail = rawValue.slice(delimIdx + MCAT_DELIMITER.length);
  const tokens = encodedTail.split(';;').filter(Boolean);
  const parsed: ProductCategoryAssignment[] = [];
  const seen = new Set<string>();

  const primaryKey = `${primaryCategory.trim().toLowerCase()}::${primarySub.toLowerCase()}`;
  if (primaryCategory.trim()) {
    seen.add(primaryKey);
  }

  for (const token of tokens) {
    const match = token.match(/^~cat~([a-zA-Z0-9_-]+)~([a-zA-Z0-9_-]+)~([^~]*)~([^~]*)$/);
    if (!match) continue;
    try {
      const catName = decodeURIComponent(match[3]).trim();
      const subName = normalizePrimarySubcategory(catName, decodeURIComponent(match[4]).trim());
      if (!catName) continue;
      const key = `${catName.toLowerCase()}::${subName.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      parsed.push(subName ? { category: catName, subcategory: subName } : { category: catName });
    } catch {
      // Ignore malformed tokens gracefully
    }
  }

  return {
    subcategory: primarySub,
    additionalCategories: parsed,
  };
}

export function dedupeAdditionalCategories(
  primaryCategory: string,
  primarySubcategory: string,
  additional?: ProductCategoryAssignment[]
): ProductCategoryAssignment[] {
  if (!Array.isArray(additional) || additional.length === 0) return [];
  const cleanPrimaryCat = (primaryCategory || '').trim().toLowerCase();
  const cleanPrimarySub = normalizePrimarySubcategory(primaryCategory, primarySubcategory).toLowerCase();
  const seen = new Set<string>();
  if (cleanPrimaryCat) {
    seen.add(`${cleanPrimaryCat}::${cleanPrimarySub}`);
  }

  const result: ProductCategoryAssignment[] = [];
  for (const item of additional) {
    const cat = typeof item?.category === 'string' ? item.category.trim().slice(0, 80) : '';
    if (!cat || cat.toLowerCase() === 'all categories') continue;
    const sub = normalizePrimarySubcategory(cat, typeof item?.subcategory === 'string' ? item.subcategory.slice(0, 80) : '');
    const key = `${cat.toLowerCase()}::${sub.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(sub ? { category: cat, subcategory: sub } : { category: cat });
    if (result.length >= 12) break;
  }
  return result;
}

export function formatCategoryAssignment(category: string, subcategory?: string): string {
  const cleanSub = normalizePrimarySubcategory(category, subcategory);
  return cleanSub ? `${category} › ${cleanSub}` : category;
}
