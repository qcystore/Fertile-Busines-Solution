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
  const nameLower = (name || '').toLowerCase();
  const fullText = `${name || ''} ${description || ''} ${sku || ''}`.toLowerCase();

  // 1. Accessories & Consumables (checked strictly on product NAME first so descriptions mentioning "includes 2 bits" or "brushless" don't hijack power tools)
  if (
    /\b(drill bit|driver bit|screw bit|router bit|core bit|sds bit|chisel bit|bit set|hole saw|cutting disc|grinding disc|flap disc|abrasive disc|diamond disc|diamond blade|saw blade|jigsaw blade|reciprocating blade|cutting wheel|grinding wheel|sanding belt|sanding sheet|sandpaper|wire brush|cup brush|wheel brush|carbon brush|glue stick|staple pin|brad nail|welding rod|welding wire|electrode|chuck key|drill chuck|socket adapter|bit holder|extension bar)\b/i.test(
      nameLower
    )
  ) {
    if (/\b(electrode|welding rod|welding wire)\b/i.test(nameLower)) {
      return 'Welding & Safety';
    }
    return 'Accessories & Consumables';
  }

  // 2. Welding & Safety
  if (
    /\b(welding|welder|inverter welder|electrode|mma|tig|mig|plasma cutter|flux core|welding helmet|electrode holder|earth clamp|safety boot|safety shoe|hard hat|safety helmet|safety goggle|safety glass|face shield|respirator|dust mask|safety harness|work glove|safety glove|leather glove|earplug|earmuff|ear muff|reflective vest|safety vest|raincoat|rain boot)\b/i.test(
      nameLower
    )
  ) {
    return 'Welding & Safety';
  }

  // 3. Construction Equipment (heavy site machinery, mixers, compactors, wheelbarrows, generators, hoists)
  if (
    /\b(concrete mixer|plate compactor|wheel\s?barrow|steel bar cutter|rebar|bar bender|tiller|tamping rammer|rammer|power trowel|floor saw|road saw|concrete vibrator|chain hoist|electric hoist|chain block|lever block|scaffold|generator|gasoline generator|diesel generator|inverter generator|jack\s?stand|hydraulic jack|bottle jack|floor jack|pallet truck|concrete cutter)\b/i.test(
      nameLower
    )
  ) {
    return 'Construction Equipment';
  }

  // 4. Lighting & Flashlights
  if (
    /\b(work light|led light|flood\s?light|flash\s?light|head\s?lamp|torch|inspection lamp|lantern|spotlight|work lamp|camping light)\b/i.test(
      nameLower
    )
  ) {
    return 'Lighting & Flashlights';
  }

  // 5. Measuring & Layout Tools
  if (
    /\b(laser distance|line laser|cross laser|laser level|spirit level|torpedo level|box level|multimeter|clamp meter|voltage tester|test pencil|caliper|micrometer|measuring tape|steel tape|fiberglass tape|measuring wheel|infrared thermometer|wall detector|stud finder|moisture meter|weighing scale|angle ruler|try square|combination square|protractor|chalk line)\b/i.test(
      nameLower
    )
  ) {
    return 'Measuring & Layout Tools';
  }

  // 6. Garden & Outdoor Tools
  if (
    /\b(lawn mower|grass trimmer|brush cutter|hedge trimmer|chain\s?saw|leaf blower|garden sprayer|knapsack sprayer|pressure sprayer|pruning shear|pruner|lopper|water timer|garden hose|hose reel|sprinkler|irrigation|water pump|submersible pump|sewage pump|peripheral pump|centrifugal pump|deep well pump|garden fork|rake|shovel|spade|pickaxe|machete|sickle|secateur)\b/i.test(
      nameLower
    )
  ) {
    return 'Garden & Outdoor Tools';
  }

  // 7. Power Tools & Cordless (MUST come BEFORE Hand Tools so cordless drills, impact wrenches, rotary hammers, circular saws, heat guns classify here)
  if (
    /\b(cordless|combo kit|impact drill|hammer drill|electric drill|magnetic drill|rotary hammer|demolition breaker|demolition hammer|impact driver|impact wrench|angle grinder|bench grinder|die grinder|straight grinder|circular saw|miter saw|mitre saw|jig\s?saw|reciprocating saw|sabre saw|table saw|band saw|cut-off saw|cutoff saw|tile cutter|marble cutter|electric planer|planer|orbital sander|sheet sander|belt sander|drywall sander|sander|polisher|wood router|trimmer router|heat gun|spray gun|paint sprayer|air compressor|pressure washer|high pressure washer|vacuum cleaner|wet and dry vacuum|battery pack|lithium-ion battery|battery charger|fast charger|electric screwdriver|multi-tool|oscillating tool|air nailer|brad nailer|pneumatic|air wrench|air ratchet|air duster|blower|electric mixer|paint mixer|glue gun|soldering iron|soldering gun|hot air gun|bench drill|drill press)\b/i.test(
      nameLower
    )
  ) {
    return 'Power Tools & Cordless';
  }

  // 8. Storage & Jobsite Equipment
  if (
    /\b(tool box|toolbox|tool bag|tool backpack|tool vest|tool belt|tool chest|tool cabinet|tool trolley|organizer|storage box|ladder|step ladder|extension ladder|platform cart|hand truck|folding cart|trolley|holster|pouch|kneepad|knee pad)\b/i.test(
      nameLower
    )
  ) {
    return 'Storage & Jobsite Equipment';
  }

  // 9. Hand Tools
  if (
    /\b(plier|pliers|wrench|spanner|screwdriver|claw hammer|machinist hammer|ball pein|rubber mallet|sledge hammer|hammer|socket set|deep socket|ratchet|chisel|hand saw|hack\s?saw|coping saw|pruning saw|utility knife|snap-off knife|box cutter|pipe cutter|bolt cutter|glass cutter|tile nipper|riveter|hand riveter|hand stapler|staple gun|caulking gun|grease gun|trowel|plastering float|file|rasp|clamp|f-clamp|c-clamp|g-clamp|bar clamp|bench vise|bench vice|gear puller|crimping|wire stripper|hex key|allen key|torx key|tin snip|aviation snip|axe|hatchet|crowbar|wrecking bar|pry bar|putty knife|scraper|punch|oil can)\b/i.test(
      nameLower
    )
  ) {
    return 'Hand Tools';
  }

  // 10. General Hardware & Tools (electrical extension sockets, locks, fasteners, painting consumables, etc.)
  if (
    /\b(extension socket|power strip|cable reel|padlock|door lock|lock|fastener|bracket|shelf bracket|screw|wall plug|anchor|hinge|bolt|nut|washer|hook|chain|rope|bungee|ratchet strap|tape|masking tape|duct tape|electrical tape|teflon|paint roller|paint brush|roller cover|adhesive|sealant|silicone|lubricant|wd-40|door closer)\b/i.test(
      nameLower
    )
  ) {
    return 'General Hardware & Tools';
  }

  // Fallback check against full text (including description) with the same safe priority
  if (/\b(welding|welder|electrode|safety helmet|safety boot)\b/i.test(fullText)) return 'Welding & Safety';
  if (/\b(concrete mixer|plate compactor|wheel\s?barrow|generator)\b/i.test(fullText)) return 'Construction Equipment';
  if (/\b(cordless|angle grinder|rotary hammer|impact wrench|impact drill|circular saw|pressure washer|air compressor)\b/i.test(fullText)) return 'Power Tools & Cordless';
  if (/\b(lawn mower|grass trimmer|water pump|sprayer|chainsaw)\b/i.test(fullText)) return 'Garden & Outdoor Tools';
  if (/\b(flashlight|headlamp|floodlight|work light)\b/i.test(fullText)) return 'Lighting & Flashlights';
  if (/\b(multimeter|laser distance|line laser|measuring tape)\b/i.test(fullText)) return 'Measuring & Layout Tools';
  if (/\b(tool box|tool bag|ladder|organizer)\b/i.test(fullText)) return 'Storage & Jobsite Equipment';
  if (/\b(pliers|wrench|spanner|screwdriver|socket set|hacksaw|hammer)\b/i.test(fullText)) return 'Hand Tools';
  if (/\b(drill bit|cutting disc|saw blade|grinding disc|flap disc|sandpaper)\b/i.test(fullText)) return 'Accessories & Consumables';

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
