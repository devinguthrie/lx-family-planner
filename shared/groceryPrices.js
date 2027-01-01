// Price estimates for the shopping list. Prices the family saved always win;
// public averages are only a rough starting point for items without one.
//
// Averages: U.S. Bureau of Labor Statistics, "Average Retail Food and Energy
// Prices" (public domain). Area "west" is the West region, "us" the U.S. city
// average. They are not prices from any particular store.
export const GROCERY_PRICE_UNITS = ['each', 'lb'];
export const MAX_GROCERY_PRICE_CENTS = 100_000;
const MAX_HISTORY = 12;

const average = (names, cents, unit, area, month, size = '') => ({
  names, cents, unit, area, month, size
});

const AVERAGE_PRICES = [
  average(['milk', 'whole milk'], 455, 'each', 'west', '2026-10', '1 gal'),
  average(['eggs', 'dozen eggs'], 230, 'each', 'us', '2026-11', '12 ct'),
  average(['butter'], 373, 'lb', 'us', '2026-11'),
  average(['cheddar', 'cheddar cheese'], 651, 'lb', 'west', '2026-11'),
  average(['american cheese'], 478, 'lb', 'us', '2026-11'),
  average(['ice cream'], 574, 'each', 'us', '2026-11', '1/2 gal'),
  average(['bread', 'white bread'], 223, 'lb', 'west', '2026-11'),
  average(['flour'], 53, 'lb', 'us', '2026-11'),
  average(['sugar'], 93, 'lb', 'us', '2026-11'),
  average(['rice', 'white rice'], 112, 'lb', 'us', '2026-11'),
  average(['pasta', 'spaghetti', 'macaroni', 'noodles'], 140, 'lb', 'us', '2026-11'),
  average(['dried beans', 'dry beans'], 162, 'lb', 'us', '2026-11'),
  average(['coffee', 'ground coffee'], 933, 'lb', 'us', '2026-11'),
  average(['potato chips', 'crisps'], 673, 'lb', 'us', '2026-11'),
  average(['soda', 'cola'], 210, 'each', 'us', '2026-11', '2 L'),
  average(['bananas'], 72, 'lb', 'west', '2026-11'),
  average(['lemons'], 187, 'lb', 'west', '2026-11'),
  average(['strawberries'], 353, 'each', 'us', '2026-11', '12 oz'),
  average(['potatoes'], 96, 'lb', 'us', '2026-11'),
  average(['tomatoes'], 253, 'lb', 'us', '2026-11'),
  average(['lettuce', 'romaine', 'romaine lettuce'], 375, 'lb', 'us', '2026-11'),
  average(['ground beef', 'hamburger meat', 'minced meat'], 734, 'lb', 'west', '2026-11'),
  average(['steak', 'beef steak'], 1460, 'lb', 'west', '2026-11'),
  average(['chicken breast', 'boneless chicken breast'], 442, 'lb', 'west', '2026-11'),
  average(['chicken', 'whole chicken'], 207, 'lb', 'west', '2026-11'),
  average(['chicken legs'], 170, 'lb', 'us', '2026-11'),
  average(['bacon'], 657, 'lb', 'west', '2026-11'),
  average(['pork chops'], 451, 'lb', 'west', '2026-11'),
  average(['ham'], 436, 'lb', 'west', '2026-11')
];

function singular(word) {
  if (word.length < 4 || /(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.endsWith('oes')) return word.slice(0, -2);
  return word.endsWith('s') ? word.slice(0, -1) : word;
}

export function groceryPriceKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map(singular)
    .join(' ');
}

const AVERAGES_BY_KEY = new Map(
  AVERAGE_PRICES.flatMap(entry =>
    entry.names.map(name => [groceryPriceKey(name), entry])
  )
);

export function parsePriceCents(value) {
  const text = String(value ?? '').trim().replace(/^\$\s*/, '').replace(',', '.');
  if (!/^(\d{1,4}(\.\d{1,2})?|\.\d{1,2})$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 && cents <= MAX_GROCERY_PRICE_CENTS ? cents : null;
}

// One item per line: "Milk 3.48", "Bananas $0.58/lb".
export function parsePriceLines(text) {
  const prices = [];
  const rejected = [];
  String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
    .forEach(line => {
      const match = line.match(
        /^(.*?\S)[\s:,=]+\$?\s*(\d{0,4}[.,]\d{2}|\d{1,4})\s*(?:(?:\/|per)\s*(lb|lbs|pound|ea|each))?$/i
      );
      const priceCents = match && parsePriceCents(match[2]);
      if (!priceCents || !groceryPriceKey(match[1])) {
        rejected.push(line);
        return;
      }
      prices.push({
        name: match[1],
        priceCents,
        unit: /^(lb|pound)/i.test(match[3] || '') ? 'lb' : 'each'
      });
    });
  return { prices, rejected };
}

// Returns null when the entry cannot be stored.
export function mergeGroceryPrice(existing, input, now = Date.now()) {
  const name = String(input?.name || '').trim().slice(0, 120);
  const key = groceryPriceKey(name);
  const priceCents = Number(input?.priceCents);
  if (
    !key || !Number.isInteger(priceCents) ||
    priceCents <= 0 || priceCents > MAX_GROCERY_PRICE_CENTS
  ) return null;
  const unit = GROCERY_PRICE_UNITS.includes(input.unit) ? input.unit : 'each';
  const history = Array.isArray(existing?.history) ? existing.history : [];
  const changed = existing &&
    (existing.priceCents !== priceCents || existing.unit !== unit);
  return {
    id: `price-${key.replace(/ /g, '-')}`,
    name,
    priceCents,
    unit,
    checkedAt: now,
    history: changed
      ? [
          {
            priceCents: existing.priceCents,
            unit: existing.unit,
            checkedAt: existing.checkedAt
          },
          ...history
        ].slice(0, MAX_HISTORY)
      : history
  };
}

export function findGroceryPrice(name, records = []) {
  const key = groceryPriceKey(name);
  if (!key) return null;
  const saved = records.find(record => groceryPriceKey(record.name) === key);
  if (saved) {
    return {
      source: 'saved',
      priceCents: saved.priceCents,
      unit: saved.unit,
      checkedAt: saved.checkedAt
    };
  }
  const entry = AVERAGES_BY_KEY.get(key);
  return entry
    ? {
        source: 'average',
        priceCents: entry.cents,
        unit: entry.unit,
        area: entry.area,
        month: entry.month,
        size: entry.size
      }
    : null;
}

// "2x" and "2" are counts, "1.5 lb" and "12 oz" are weights. Anything else
// ("large", "500 g") counts as one.
export function parseGroceryQuantity(value) {
  const match = String(value || '').trim().toLowerCase().replace(',', '.')
    .match(/^(\d+(?:\.\d+)?)\s*(x|×|stk|pcs?|lbs?|pounds?|oz)?$/);
  const amount = match ? Number(match[1]) : 0;
  if (!amount || amount > 1000) return { count: 1, pounds: null };
  if (match[2] === 'oz') return { count: 1, pounds: amount / 16 };
  if (/^(lb|pound)/.test(match[2] || '')) return { count: 1, pounds: amount };
  return { count: amount, pounds: null };
}

export function estimateGroceryItem(item, records = []) {
  const price = findGroceryPrice(item?.name, records);
  if (!price) return null;
  const { count, pounds } = parseGroceryQuantity(item.quantity);
  const factor = price.unit === 'lb' ? pounds ?? count : count;
  return { ...price, totalCents: Math.round(price.priceCents * factor) };
}

export function estimateGroceryList(items = [], records = []) {
  const summary = { totalCents: 0, priced: 0, averages: 0, count: items.length };
  items.forEach(item => {
    const estimate = estimateGroceryItem(item, records);
    if (!estimate) return;
    summary.totalCents += estimate.totalCents;
    summary.priced += 1;
    if (estimate.source === 'average') summary.averages += 1;
  });
  return summary;
}

export function shoppingSettings(familySettings) {
  const shopping = familySettings?.shopping || {};
  return {
    bringEnabled: shopping.bringEnabled !== false,
    priceEstimatesEnabled: shopping.priceEstimatesEnabled === true,
    storeName: String(shopping.storeName || '').trim().slice(0, 80)
  };
}
