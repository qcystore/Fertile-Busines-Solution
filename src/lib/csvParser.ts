import { Product } from '../types';

export interface ParsedCsvResult {
  products: Product[];
  totalRowsProcessed: number;
  recognizedColumns: {
    skuIdx: number;
    nameIdx: number;
    descIdx: number;
    priceIdx: number;
    catIdx: number;
    brandIdx: number;
    wholesaleIdx: number;
    moqIdx: number;
    stockIdx: number;
  };
}

/**
 * RFC 4180 Compliant CSV Parser
 * Handles multiline quoted strings (e.g. descriptions spanning multiple lines),
 * quotes within cells, comma / tab separators, and flexible column headers.
 */
export function parseRFC4180Csv(rawText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const cleanText = rawText.replace(/^\uFEFF/, ''); // Strip BOM if present

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (nextChar === '"') {
          currentField += '"';
          i++; // Skip escaped quote
        } else {
          inQuotes = false; // End of quoted field
        }
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',' || char === '\t') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\r') {
        if (nextChar === '\n') {
          i++; // Skip \n
        }
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some(cell => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some(cell => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Infer equipment category from item name, description and SKU
 */
export function inferCategoryFromItem(name: string, description: string, sku: string): string {
  const text = `${name} ${description} ${sku}`.toLowerCase();

  if (/bit|disc|blade|drill bit|sanding|flap disc|hole saw|router bit|bimetal|brush|abrasive|consumable/i.test(text)) {
    return 'Accessories & Consumables';
  }
  if (/concrete mixer|plate compactor|wheelbarrow|steel bar cutter|bender|tiller|rammer|power trowel|floor saw|road saw|hoist/i.test(text)) {
    return 'Construction Equipment';
  }
  if (/water timer|lawn shear|garden sprayer|grass trimmer|lawn mower|hedge trimmer|pruner|chainsaw|blower|water pump|sprayer|irrigation/i.test(text)) {
    return 'Garden & Outdoor Tools';
  }
  if (/fastener|bracket|padlock|lock|chain tie|shelf bracket|hardware|screw|plug|hinge|bolt|hook/i.test(text)) {
    return 'General Hardware & Tools';
  }
  if (/plier|wrench|screwdriver|hammer|socket|chisel|cutter|riveter|staple|tape|file|saw|trowel|spanner|vice|clamp|puller|gun/i.test(text)) {
    return 'Hand Tools';
  }
  if (/work light|torch|headlamp|flashlight|floodlight|lamp/i.test(text)) {
    return 'Lighting & Flashlights';
  }
  if (/laser distance|line laser|multimeter|caliper|ruler|scale|thermometer|measuring wheel|level|detector|tester|multimeter|clamp meter/i.test(text)) {
    return 'Measuring & Layout Tools';
  }
  if (/drill|impact driver|angle grinder|rotary hammer|heat gun|sander|circular saw|jig saw|planer|polisher|cut-off|combo kit|demolition breaker|multi-tool|router|trimmer|blower|compressor|pressure washer/i.test(text)) {
    return 'Power Tools & Cordless';
  }
  if (/tool box|tool bag|backpack|vest|organizer|ladder|glue gun|cart|chest|holster/i.test(text)) {
    return 'Storage & Jobsite Equipment';
  }
  if (/welding|welder|electrode|mma|tig|mig|plasma|flux|safety boot|helmet|goggles|mask|harness|gloves|earplug|earmuff|respirator|safety/i.test(text)) {
    return 'Welding & Safety';
  }

  return 'General Hardware & Tools';
}

/**
 * Infer brand from SKU, Name, or Description
 */
export function inferBrandFromItem(sku: string, name: string, description: string): string {
  const text = `${sku} ${name} ${description}`.toUpperCase();
  if (text.includes('INGCO') || sku.startsWith('ING') || sku.startsWith('ERCVC') || sku.startsWith('COSLI') || sku.startsWith('CDLI') || sku.startsWith('CIWLI') || sku.startsWith('CRHLI') || sku.startsWith('CAGLI') || sku.startsWith('HES') || sku.startsWith('HKT') || sku.startsWith('HSD') || sku.startsWith('HCH') || sku.startsWith('HMH')) {
    return 'INGCO';
  }
  if (text.includes('TOTAL')) {
    return 'TOTAL';
  }
  if (text.includes('BOSCH')) {
    return 'Bosch';
  }
  if (text.includes('DEWALT')) {
    return 'DeWalt';
  }
  if (text.includes('MAKITA')) {
    return 'Makita';
  }
  return 'INGCO';
}

/**
 * Process raw CSV text into a structured Product list
 */
export function processProductCsv(rawText: string): ParsedCsvResult {
  const rows = parseRFC4180Csv(rawText);
  if (rows.length < 2) {
    throw new Error('CSV file must contain a header row and at least one data row.');
  }

  const headers = rows[0].map(h => h.toLowerCase().trim().replace(/^"|"$/g, ''));

  // Header column index matching
  const findCol = (keywords: string[]): number => {
    return headers.findIndex(h => keywords.some(k => h === k || h.includes(k)));
  };

  const skuIdx = findCol(['sku', 'model', 'item code', 'part no', 'code']);
  const nameIdx = findCol(['product name', 'item name', 'name', 'title']);
  const descIdx = findCol(['description & features', 'description', 'features', 'specs', 'details']);
  const priceIdx = findCol(['price', 'retail price', 'retail', 'unit price', 'price (ghc)', 'price (gh₵)']);
  const catIdx = findCol(['category', 'dept', 'group']);
  const brandIdx = findCol(['brand', 'manufacturer', 'make']);
  const wholesaleIdx = findCol(['wholesale price', 'wholesale', 'trade price']);
  const moqIdx = findCol(['moq', 'wholesale moq', 'minimum order']);
  const stockIdx = findCol(['stock', 'qty', 'inventory', 'quantity']);

  const recognizedColumns = {
    skuIdx: skuIdx >= 0 ? skuIdx : 0,
    nameIdx: nameIdx >= 0 ? nameIdx : 1,
    descIdx: descIdx >= 0 ? descIdx : 2,
    priceIdx: priceIdx >= 0 ? priceIdx : 3,
    catIdx,
    brandIdx,
    wholesaleIdx,
    moqIdx,
    stockIdx,
  };

  const products: Product[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0 || !row.some(cell => cell.trim().length > 0)) continue;

    const rawSku = (skuIdx >= 0 && row[skuIdx]) ? row[skuIdx] : `SKU-${i}`;
    const rawName = (nameIdx >= 0 && row[nameIdx]) ? row[nameIdx] : `Product ${rawSku}`;
    const rawDesc = (descIdx >= 0 && row[descIdx]) ? row[descIdx] : '';
    const rawPriceStr = (priceIdx >= 0 && row[priceIdx]) ? row[priceIdx] : '0';

    const sku = rawSku.trim().toUpperCase();
    const name = rawName.trim();
    const description = rawDesc.trim();

    // Clean numeric price (strip currency symbols and commas)
    const cleanedPriceStr = rawPriceStr.replace(/[^0-9.]/g, '');
    const retailPrice = parseFloat(cleanedPriceStr) || 0;

    const wholesalePrice = wholesaleIdx >= 0 && row[wholesaleIdx] 
      ? parseFloat(row[wholesaleIdx].replace(/[^0-9.]/g, '')) || Math.round(retailPrice * 0.85)
      : Math.round(retailPrice * 0.85);

    const wholesaleMoq = moqIdx >= 0 && row[moqIdx] 
      ? parseInt(row[moqIdx], 10) || 1
      : (retailPrice > 1000 ? 1 : retailPrice > 300 ? 2 : 3);

    const inventoryCount = stockIdx >= 0 && row[stockIdx]
      ? parseInt(row[stockIdx], 10) || 25
      : 25;

    const category = catIdx >= 0 && row[catIdx] && row[catIdx].trim()
      ? row[catIdx].trim()
      : inferCategoryFromItem(name, description, sku);

    const brand = brandIdx >= 0 && row[brandIdx] && row[brandIdx].trim()
      ? row[brandIdx].trim()
      : inferBrandFromItem(sku, name, description);

    // Extract bullet points from multiline description
    const lines = description.split('\n').map(l => l.trim()).filter(Boolean);
    const keyFeatures = lines.length > 0 ? lines.slice(0, 5) : ['Industrial Grade Quality', 'Commercial Depot Stock'];

    // Specs key-value array
    const specs = [
      { label: 'Model SKU', value: sku },
      { label: 'Brand', value: brand },
      { label: 'Category', value: category },
    ];

    if (lines.length > 0) {
      lines.slice(0, 8).forEach((line, idx) => {
        if (line.includes(':')) {
          const [k, v] = line.split(':');
          if (k && v) specs.push({ label: k.trim(), value: v.trim() });
        } else {
          specs.push({ label: `Spec ${idx + 1}`, value: line });
        }
      });
    }

    const productId = `prod-imp-${i}-${sku.toLowerCase().replace(/[^a-z0-9]/g, '')}`;

    products.push({
      id: productId,
      sku,
      name,
      brand,
      category,
      subcategory: category,
      retailPrice,
      wholesalePrice,
      wholesaleTiers: [
        { minQty: wholesaleMoq, pricePerUnit: wholesalePrice, discountPct: 15 },
        { minQty: wholesaleMoq * 3, pricePerUnit: Math.round(wholesalePrice * 0.9), discountPct: 22 },
      ],
      wholesaleMoq,
      inventoryCount,
      stockStatus: inventoryCount > 0 ? 'in-stock' : 'lead-time-required',
      depotLocation: 'Ghana Central Depot - Spintex',
      image: '', // Will display default high-res industrial SVG/photo or image matcher
      galleryImages: [],
      shortDescription: description.slice(0, 180) || `${name} for commercial and site application.`,
      fullDescription: description || `${name} - High performance industrial grade equipment.`,
      keyFeatures,
      specs,
      certifications: ['CE', 'ISO 9001'],
      warranty: '1-Year Commercial Warranty',
      leadTimeDays: 1,
      weightKg: 10,
      isPopular: i <= 10,
    });
  }

  return {
    products,
    totalRowsProcessed: products.length,
    recognizedColumns,
  };
}
