import { STORAGE_KEYS, purgeLegacyCaches } from '../constants/data';

export const getOrderLocalDateString = (order: any) => {
  if (order.createdAt) {
    let dateObj: Date;
    if (typeof order.createdAt.toDate === 'function') {
      dateObj = order.createdAt.toDate();
    } else if (order.createdAt.seconds) {
      dateObj = new Date(order.createdAt.seconds * 1000);
    } else {
      dateObj = new Date(order.createdAt);
    }
    if (!isNaN(dateObj.getTime())) {
      return dateObj;
    }
  }
  
  if (order.date && order.date !== "N/A") {
    const datePart = order.date.split(',')[0].trim();
    return datePart;
  }
  return "N/A";
};

export const formatOrderGroupDate = (dateStrOrObj: any) => {
  if (!dateStrOrObj || dateStrOrObj === "N/A") return "Other";
  
  let datePart = "";
  let dateObj: Date | null = null;
  
  if (dateStrOrObj instanceof Date) {
    dateObj = dateStrOrObj;
    datePart = dateObj.toLocaleDateString("en-US");
  } else {
    datePart = String(dateStrOrObj).trim();
  }
  
  if (!dateObj) {
    const parts = datePart.split(/[\/\-]/);
    if (parts.length === 3) {
      const bengaliToEnglishMap: Record<string, string> = {
        '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
        '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
      };
      const toEnglishDigits = (str: string) => str.replace(/[০-৯]/g, m => bengaliToEnglishMap[m] || m);
      
      const p0 = parseInt(toEnglishDigits(parts[0]));
      const p1 = parseInt(toEnglishDigits(parts[1]));
      const p2 = parseInt(toEnglishDigits(parts[2]));
      
      if (!isNaN(p0) && !isNaN(p1) && !isNaN(p2)) {
        if (p0 > 1000) {
          dateObj = new Date(p0, p1 - 1, p2);
        } else {
          dateObj = new Date(p2, p1 - 1, p0);
        }
      }
    }
  }

  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  
  const todayStrBn = today.toLocaleDateString("en-US");
  const yesterdayStrBn = yesterday.toLocaleDateString("en-US");
  const todayStrEn = today.toLocaleDateString("en-US");
  const yesterdayStrEn = yesterday.toLocaleDateString("en-US");

  const enMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const toBengaliDigits = (num: number | string) => String(num);

  const getFormattedDateText = (d: Date) => {
    const day = d.getDate();
    const month = enMonths[d.getMonth()];
    const year = d.getFullYear();
    return `${toBengaliDigits(day)} ${month}, ${toBengaliDigits(year)}`;
  };
  
  if (dateObj && !isNaN(dateObj.getTime())) {
    const isToday = dateObj.toDateString() === today.toDateString();
    const isYesterday = dateObj.toDateString() === yesterday.toDateString();
    
    if (isToday) {
      return `Today (${getFormattedDateText(dateObj)})`;
    } else if (isYesterday) {
      return `Yesterday (${getFormattedDateText(dateObj)})`;
    } else {
      return getFormattedDateText(dateObj);
    }
  }
  
  if (datePart === todayStrBn || datePart === todayStrEn) {
    return `Today (${datePart})`;
  } else if (datePart === yesterdayStrBn || datePart === yesterdayStrEn) {
    return `Yesterday (${datePart})`;
  }
  
  return datePart;
};

export const toBengaliNumber = (num: number | string) => {
  return String(num);
};

export const formatEnglishDateTime = (dateVal: any): string => {
  if (!dateVal) return "-";
  
  const bengaliToEnglishMap: Record<string, string> = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
  };
  const toEnglishDigits = (str: string) => str.replace(/[০-৯]/g, m => bengaliToEnglishMap[m] || m);

  if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
    return dateVal.toLocaleString("en-US", { dateStyle: "short", timeStyle: "medium" });
  }

  if (typeof dateVal === 'object') {
    if (typeof dateVal.toDate === 'function') {
      const d = dateVal.toDate();
      if (!isNaN(d.getTime())) return d.toLocaleString("en-US", { dateStyle: "short", timeStyle: "medium" });
    }
    if (dateVal.seconds) {
      const d = new Date(dateVal.seconds * 1000);
      if (!isNaN(d.getTime())) return d.toLocaleString("en-US", { dateStyle: "short", timeStyle: "medium" });
    }
  }

  const str = String(dateVal).trim();
  return toEnglishDigits(str);
};

export const getYouTubeEmbedUrl = (url: string) => {
  if (!url) return null;
  const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=|shorts\/)([^#&?]*).*/;
  const match = url.match(regExp);
  return (match && match[2].length === 11) ? `https://www.youtube.com/embed/${match[2]}` : null;
};

export const cleanLatex = (text: string) => {
  if (!text) return text;
  let cleaned = text;
  cleaned = cleaned.replace(/\\times/g, "x");
  cleaned = cleaned.replace(/\\text\{([^}]*)\}/g, "$1");
  cleaned = cleaned.replace(/\$/g, "");
  return cleaned;
};

export const sumValues = (obj: Record<string, number>): number => { const vals = Object.values(obj); let s = 0; for (const v of vals) s += Number(v); return s; };

/**
 * Professional, concise e-commerce slug generator.
 * Converts symbols (& -> and, + -> plus, @ -> at, decimals 22.5 -> 22-5),
 * strips illegal characters while keeping clean English/Bengali alphanumeric words,
 * and cleanly truncates at word boundaries.
 */
export const slugify = (text: string, maxLen = 38): string => {
  if (!text) return "";
  let s = text
    .toString()
    .trim()
    .replace(/&/g, " and ")
    .replace(/\+/g, " plus ")
    .replace(/@/g, " at ")
    .replace(/(\d)\.(\d)/g, "$1-$2")
    .toLowerCase()
    .replace(/[^\w\s\u0980-\u09FF-]/g, "")
    .replace(/[\s_–—-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (s.length > maxLen) {
    const cut = s.substring(0, maxLen);
    const lastHyphen = cut.lastIndexOf("-");
    s = (lastHyphen > 10 ? cut.substring(0, lastHyphen) : cut).replace(/-+$/, "");
  }

  return s;
};

/**
 * Generates a clean, short, standard product URL slug.
 * Prioritizes:
 * 1. Explicit custom slug (e.g. "awei-p103")
 * 2. Short SMS Name (e.g. "galaxy-a55-491298")
 * 3. Shortened core name (max ~35 chars) + short 6-digit ID suffix
 */
export const getProductSlug = (product: any): string => {
  if (!product) return "";
  
  // 1. Explicit custom slug set by admin
  if (product.slug && typeof product.slug === "string" && product.slug.trim()) {
    const custom = slugify(product.slug.trim(), 50);
    if (custom) return custom;
  }

  // 2. Short SMS Name if available
  if (product.smsName && typeof product.smsName === "string" && product.smsName.trim().length >= 3) {
    const smsSlug = slugify(product.smsName.trim(), 35);
    const prodId = product.id ? String(product.id).trim() : "";
    if (smsSlug) {
      if (prodId && !smsSlug.includes(prodId.toLowerCase())) {
        const shortId = prodId.length > 8 ? prodId.slice(-6) : prodId;
        return `${smsSlug}-${shortId}`;
      }
      return smsSlug;
    }
  }

  // 3. Compact core name with short ID suffix
  const rawName = product.name || product.title || "";
  const nameSlug = slugify(rawName, 35);
  const prodId = product.id ? String(product.id).trim() : "";

  if (nameSlug && prodId) {
    if (nameSlug.endsWith(prodId.toLowerCase())) {
      return nameSlug;
    }
    const shortId = prodId.length > 8 ? prodId.slice(-6) : prodId;
    return `${nameSlug}-${shortId}`;
  }

  return nameSlug || prodId || "";
};

/**
 * Standard Short Product Path: /p/{slug}
 * (e.g. https://ishopbd.com/p/awei-pa-103-491298)
 */
export const getProductPath = (product: any): string => {
  const slug = getProductSlug(product);
  return slug ? `/p/${slug}` : "/";
};

/**
 * Robust helper to extract product identifier from the current browser URL.
 * Supports /p/:slug, /product/:slug, ?p=..., ?product=..., ?landing=..., ?id=...
 * Cleanly strips query params (e.g. ?fbclid=...), trailing slashes, and hash fragments.
 */
export const getProductIdFromUrl = (): string | null => {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname || '';
  const urlParams = new URLSearchParams(window.location.search);

  // 1. Query parameters (?product=..., ?p=..., ?landing=..., ?id=...)
  const queryId = urlParams.get('product') || urlParams.get('p') || urlParams.get('landing') || urlParams.get('id');
  if (queryId && queryId.trim()) {
    return decodeURIComponent(queryId.trim());
  }

  // 2. Short /p/:slug or legacy /product/:slug
  if (path.startsWith('/p/')) {
    const raw = path.replace(/^\/p\//, '').replace(/\/+$/, '').split('/')[0].split('?')[0];
    if (raw && raw.trim()) return decodeURIComponent(raw.trim());
  } else if (path.startsWith('/product/')) {
    const raw = path.replace(/^\/product\//, '').replace(/\/+$/, '').split('/')[0].split('?')[0];
    if (raw && raw.trim()) return decodeURIComponent(raw.trim());
  }

  return null;
};

/**
 * Robust, multi-strategy product finder from URL slug or ID.
 */
export const findProductBySlugOrId = (products: any[], slugOrId: string): any => {
  if (!products || !Array.isArray(products) || !slugOrId) return null;
  let decoded = decodeURIComponent(String(slugOrId)).trim().toLowerCase();
  decoded = decoded.replace(/\/+$/, '').split('?')[0].split('#')[0];
  if (!decoded) return null;
  
  // 1. Direct ID match (e.g. "1740523491298" or "p103")
  let found = products.find(p => String(p.id).toLowerCase() === decoded);
  if (found) return found;

  // 2. Direct Product Code match (e.g. "SAM-A55", "PA-103")
  found = products.find(p => p.code && String(p.code).trim().toLowerCase() === decoded);
  if (found) return found;

  // 3. Direct slug match (custom slug or exact match)
  found = products.find(p => p.slug && String(p.slug).trim().toLowerCase() === decoded);
  if (found) return found;

  // 4. Computed getProductSlug match
  found = products.find(p => getProductSlug(p).toLowerCase() === decoded);
  if (found) return found;

  // 5. Normalized slug comparison (handles dots vs dashes, spaces, etc.)
  const normalizedInput = slugify(decoded, 60);
  if (normalizedInput) {
    found = products.find(p => getProductSlug(p).toLowerCase() === normalizedInput || slugify(p.slug || '').toLowerCase() === normalizedInput);
    if (found) return found;
  }

  // 6. Trailing segment as full ID or 6-digit short ID suffix
  const parts = decoded.split('-');
  if (parts.length > 1) {
    const lastPart = parts[parts.length - 1];
    if (lastPart) {
      found = products.find(p => {
        const pid = String(p.id).toLowerCase();
        return pid === lastPart || (lastPart.length >= 4 && pid.endsWith(lastPart));
      });
      if (found) return found;
    }

    // Try multi-hyphen candidate IDs from the right
    for (let i = 1; i < parts.length; i++) {
      const candidateId = parts.slice(i).join('-');
      found = products.find(p => {
        const pid = String(p.id).toLowerCase();
        return pid === candidateId || (candidateId.length >= 4 && pid.endsWith(candidateId));
      });
      if (found) return found;
    }
  }

  // 7. Substring ID match (if ID is longer than 5 chars and contained in URL)
  found = products.find(p => p.id && String(p.id).length >= 5 && decoded.includes(String(p.id).toLowerCase()));
  if (found) return found;

  // 8. SMS Name slug match
  found = products.find(p => p.smsName && slugify(p.smsName).toLowerCase() === decoded);
  if (found) return found;

  // 9. Slugified name match (without ID attached)
  found = products.find(p => slugify(p.name || '', 60).toLowerCase() === decoded || slugify(p.name || '', 60).toLowerCase() === normalizedInput);
  if (found) return found;

  // 10. StartsWith or Partial match as resilient fallback
  found = products.find(p => {
    const nameSlug = slugify(p.name || '', 40).toLowerCase();
    return nameSlug && (decoded.startsWith(nameSlug) || nameSlug.startsWith(decoded) || normalizedInput.startsWith(nameSlug) || nameSlug.startsWith(normalizedInput));
  });
  if (found) return found;

  return null;
};

export const getCategorySlug = (category: any): string => {
  const name = typeof category === 'string' ? category : (category?.name || '');
  return slugify(name);
};

export const getSubcategorySlug = (subcategory: string): string => {
  return slugify(subcategory || '');
};

export const getCategoryPath = (category: any, subcategory?: string | null): string => {
  const slug = getCategorySlug(category);
  if (!slug) return '/';
  if (subcategory && subcategory.toLowerCase() !== 'all') {
    const subSlug = slugify(subcategory);
    if (subSlug) {
      return `/category/${slug}/${subSlug}`;
    }
  }
  return `/category/${slug}`;
};

export const findSubcategoryBySlug = (category: any, subSlug: string): string | null => {
  if (!category || !subSlug) return null;
  const subcats: string[] = Array.isArray(category.subcategories) ? category.subcategories : [];
  const decoded = decodeURIComponent(subSlug).trim().toLowerCase();
  
  // 1. Direct name match
  let found = subcats.find(s => (s || '').trim().toLowerCase() === decoded);
  if (found) return found;

  // 2. Slugified match
  found = subcats.find(s => slugify(s || '').toLowerCase() === decoded);
  if (found) return found;

  // 3. Fallback partial/includes match
  found = subcats.find(s => {
    const sl = slugify(s || '').toLowerCase();
    return sl.includes(decoded) || decoded.includes(sl);
  });
  if (found) return found;

  return null;
};

export const findSubcategoryFromProductsOrCategory = (
  category: any,
  subSlug: string,
  products?: any[]
): string | null => {
  if (!subSlug) return null;
  const fromCat = findSubcategoryBySlug(category, subSlug);
  if (fromCat) return fromCat;

  const decoded = decodeURIComponent(subSlug).trim().toLowerCase();

  // Check products subcategory field if available
  if (products && Array.isArray(products)) {
    const catName = typeof category === 'string' ? category : (category?.name || '');
    const prods = catName 
      ? products.filter(p => (p.category || '').toLowerCase() === catName.toLowerCase())
      : products;
    
    for (const p of prods) {
      const sub = (p.subcategory || '').trim();
      if (!sub) continue;
      if (sub.toLowerCase() === decoded || slugify(sub).toLowerCase() === decoded) {
        return sub;
      }
    }
  }

  // Fallback: convert slug to human-readable title (e.g. "wireless-mic" -> "Wireless Mic")
  return decoded.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
};

export const findCategoryBySlug = (categories: any[], slug: string): any => {
  if (!categories || !Array.isArray(categories) || !slug) return null;
  const decoded = decodeURIComponent(slug).trim().toLowerCase();
  
  // 1. Direct name match
  let found = categories.find(c => {
    const name = (typeof c === 'string' ? c : c?.name || '').toLowerCase();
    return name === decoded;
  });
  if (found) return found;

  // 2. Slugified name match
  found = categories.find(c => {
    const name = typeof c === 'string' ? c : c?.name || '';
    return slugify(name).toLowerCase() === decoded;
  });
  if (found) return found;

  // 3. Keyword / synonym match for Bengali / English searches
  found = categories.find(c => {
    const name = (typeof c === 'string' ? c : c?.name || '').toLowerCase();
    if (decoded.includes('fan') && name.includes('fan')) return true;
    if ((decoded.includes('power') || decoded.includes('bank')) && (name.includes('power') || name.includes('bank'))) return true;
    if (decoded.includes('mic') && (name.includes('mic') || name.includes('audio') || name.includes('sound'))) return true;
    if (decoded.includes('watch') && name.includes('watch')) return true;
    if ((decoded.includes('headphone') || decoded.includes('earbud') || decoded.includes('earphone')) && name.includes('headphone')) return true;
    if (decoded.includes('jacket') && (name.includes('jacket') || name.includes('winter') || name.includes('clothing'))) return true;
    if (decoded.includes('organic') && (name.includes('organic') || name.includes('food') || name.includes('grocery'))) return true;
    return false;
  });
  if (found) return found;

  return null;
};

/**
 * Universal product to category / subcategory matching engine
 * Used by SSR and client-side filtering to ensure complete category listings
 */
export const matchProductToCategory = (product: any, categoryOrSlug: string): boolean => {
  if (!product || product.deleted || product.isPublished === false || !categoryOrSlug) return false;
  const target = categoryOrSlug.trim().toLowerCase();
  if (target === 'all') return true;

  const targetSlug = slugify(target);
  const pCat = (product.category || '').trim().toLowerCase();
  const pSubcat = (product.subcategory || '').trim().toLowerCase();
  const pCatSlug = slugify(pCat);
  const pSubcatSlug = slugify(pSubcat);
  const name = (product.name || '').toLowerCase();

  // 1. Direct equality with category or subcategory name or slug
  if (pCat === target || pSubcat === target || pCatSlug === targetSlug || pSubcatSlug === targetSlug) {
    return true;
  }

  // 2. High-intent semantic mapping for known categories
  switch (targetSlug) {
    case 'power-bank':
    case 'powerbank':
      return pCatSlug.includes('power-bank') || pSubcatSlug.includes('power-bank') ||
             name.includes('power bank') || name.includes('powerbank') || name.includes('পাওয়ার ব্যাংক');
    case 'charger-fan':
    case 'fan':
    case 'rechargeable-fan':
      return pCatSlug.includes('electrical') || pSubcatSlug.includes('fan') || pCatSlug.includes('fan') ||
             name.includes('fan') || name.includes('ফ্যান');
    case 'microphone':
    case 'wireless-mic':
    case 'mic':
      return pSubcatSlug.includes('microphone') || pSubcatSlug.includes('mic') ||
             name.includes('microphone') || name.includes('মাইক্রোফোন') || name.includes('lavalier') ||
             /\bmic\b/i.test(name);
    case 'smart-watch':
    case 'smartwatch':
      return pSubcatSlug.includes('smart-watch') || pSubcatSlug.includes('smartwatch') ||
             name.includes('smart watch') || name.includes('smartwatch') || name.includes('স্মার্ট ওয়াচ');
    case 'lifestyle-watch':
    case 'watch':
    case 'watches':
      return pCatSlug.includes('lifestyle') || pSubcatSlug.includes('watch') ||
             name.includes('watch') || name.includes('ঘড়ি');
    case 'headphone':
    case 'earbuds':
    case 'earphone':
      return pSubcatSlug.includes('headphone') || pSubcatSlug.includes('earbud') || pSubcatSlug.includes('neckband') ||
             name.includes('headphone') || name.includes('earbud') || name.includes('neckband') || name.includes('হেডফোন');
    case 'mobile-accessories':
    case 'gadgets':
      return pCatSlug.includes('gadget') || pSubcatSlug.includes('stick') || pSubcatSlug.includes('bracket') ||
             pSubcatSlug.includes('tripod') || name.includes('tripod') || name.includes('mount') || name.includes('bracket') || name.includes('selfie');
    case 'jacket':
    case 'winter-collection':
      return pCatSlug.includes('jacket') || pSubcatSlug.includes('jacket') ||
             name.includes('jacket') || name.includes('জ্যাকেট') || name.includes('winter') || name.includes('hoodie');
    case 'organic-food':
    case 'organic':
      return pCatSlug.includes('organic') || pSubcatSlug.includes('organic') ||
             name.includes('organic') || name.includes('আম') || name.includes('mango') || name.includes('মধু');
    default: {
      const cleanTarget = targetSlug.replace(/-/g, ' ');
      return pCatSlug.includes(targetSlug) || pSubcatSlug.includes(targetSlug) ||
             (cleanTarget.length >= 3 && name.includes(cleanTarget));
    }
  }
};

export const normalizeProduct = (p: any): any => {
  if (!p) return p;
  let stock = Number(p.stock !== undefined && p.stock !== null ? p.stock : 0);
  if (Array.isArray(p.variants) && p.variants.length > 0) {
    const hasVariantStocks = p.variants.some((v: any) => v && v.stock !== undefined && v.stock !== null);
    if (hasVariantStocks) {
      const sum = p.variants.reduce((acc: number, v: any) => acc + (Number(v?.stock) || 0), 0);
      stock = Math.max(0, sum);
    } else {
      stock = Math.max(0, stock);
    }
  } else {
    stock = Math.max(0, stock);
  }
  return {
    ...p,
    stock
  };
};

export const normalizeProducts = (prods: any[]): any[] => {
  if (!Array.isArray(prods)) return [];
  return prods.map(normalizeProduct);
};

const isProxyImage = (v: any): v is string => typeof v === 'string' && /^\/api\/product-image\//.test(v);

const proxyParam = (url: string, names: string[]): number | null => {
  const q = url.split('?')[1] || '';
  for (const part of q.split('&')) {
    const [k, val] = part.split('=');
    if (names.includes(k) && val !== undefined && /^\d+$/.test(val)) return Number(val);
  }
  return null;
};

/**
 * Replaces lean /api/product-image/... links (which only point at a photo) with the real photo
 * stored in Firestore, so an admin edit never overwrites a product photo with a link to itself.
 * A link is only replaced when the stored value at the matching place is a real photo.
 */
export const restoreProxyImages = (
  data: { image?: any; images?: any[]; variants?: any[] },
  stored: { image?: any; images?: any[]; variants?: any[] }
): { image: any; images: any[]; variants: any[] } => {
  const real = (v: any) => (typeof v === 'string' && v.length > 0 && !isProxyImage(v) ? v : null);
  const resolve = (link: string): string => {
    const variantIdx = proxyParam(link, ['variant']);
    if (variantIdx !== null) return real(stored.variants?.[variantIdx]?.image) || link;
    const idx = proxyParam(link, ['index', 'idx']);
    if (idx !== null) return real(stored.images?.[idx]) || link;
    return real(stored.image) || real(stored.images?.[0]) || link;
  };
  const image = isProxyImage(data.image) ? resolve(data.image) : data.image;
  const images = (Array.isArray(data.images) ? data.images : []).map((img: any) => (isProxyImage(img) ? resolve(img) : img));
  const variants = (Array.isArray(data.variants) ? data.variants : []).map((v: any) =>
    v && isProxyImage(v.image) ? { ...v, image: resolve(v.image) } : v
  );
  return { image, images, variants };
};

/**
 * Cheap, stable fingerprint of an image string (FNV-1a over its length and a sample of characters).
 * Used as ?v= so that a changed product photo gets a new URL and no cache shows the old photo.
 */
export const quickImageVersion = (img: string): string => {
  let h = 0x811c9dc5;
  const s = String(img || '');
  const step = Math.max(1, Math.floor(s.length / 4096));
  const mix = (c: number) => {
    h ^= c;
    h = Math.imul(h, 0x01000193) >>> 0;
  };
  mix(s.length & 0xff); mix((s.length >>> 8) & 0xff); mix((s.length >>> 16) & 0xff);
  for (let i = 0; i < s.length; i += step) mix(s.charCodeAt(i));
  for (let i = Math.max(0, s.length - 256); i < s.length; i++) mix(s.charCodeAt(i));
  return h.toString(36);
};

/**
 * Strips massive base64 payloads and bulky fields (landingConfig, excessive descriptions)
 * so products can be stored compactly in localStorage (~50 KB vs ~9,000 KB).
 */
export const toLeanProductCache = (products: any[]): any[] => {
  if (!Array.isArray(products)) return [];
  return products.map((p: any) => {
    if (!p) return p;
    const lean: any = { ...p };

    // 1. Remove bulky landingConfig from offline cache
    delete lean.landingConfig;

    const pid = encodeURIComponent(p.id || '');

    // 2. Replace huge base64 main image with proxy URL or lightweight string
    if (typeof lean.image === 'string' && lean.image.startsWith('data:')) {
      lean.image = `/api/product-image/${pid}?v=${quickImageVersion(p.image)}`;
    }

    // 3. Compact gallery images array (map before filter so indexes match Firestore positions)
    if (Array.isArray(lean.images)) {
      lean.images = lean.images
        .map((img: any, idx: number) => {
          if (typeof img !== 'string' || img.trim().length === 0) return null;
          if (img.startsWith('data:')) {
            return `/api/product-image/${pid}?index=${idx}&v=${quickImageVersion(img)}`;
          }
          return img;
        })
        .filter((img: any) => typeof img === 'string');
    }

    // 3b. Variant (colour) photos keep their own image instead of the main photo
    if (Array.isArray(lean.variants)) {
      lean.variants = lean.variants.map((v: any, vIdx: number) => {
        if (v && typeof v.image === 'string' && v.image.startsWith('data:')) {
          return { ...v, image: `/api/product-image/${pid}?variant=${vIdx}&v=${quickImageVersion(v.image)}` };
        }
        return v;
      });
    }

    // 4. Truncate oversized descriptions in offline cache
    if (typeof lean.description === 'string' && lean.description.length > 500) {
      lean.description = lean.description.substring(0, 500);
    }

    return lean;
  });
};

/**
 * Ultra-safe localStorage getter that never throws even if cookies/storage are disabled.
 */
export const safeGetLocalStorage = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
};

/**
 * Ultra-safe localStorage setter that handles QuotaExceededError gracefully and never crashes.
 */
export const safeSetLocalStorage = (key: string, value: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err: any) {
    console.warn(`[STORAGE] Quota exceeded or storage unavailable for key "${key}". Attempting cleanup...`);
    try {
      purgeLegacyCaches();
      // Try again after cleaning legacy keys
      localStorage.setItem(key, value);
      return true;
    } catch (retryErr) {
      console.warn(`[STORAGE] Retry failed for key "${key}". Ignoring gracefully without crashing.`);
      return false;
    }
  }
};

/**
 * Production-grade product cache persistence:
 * Converts catalog to lean representation, writes safely to localStorage, and records timestamps.
 */
export const saveProductsToCache = (products: any[], updatedAt?: string): boolean => {
  if (!Array.isArray(products) || products.length === 0) return false;
  
  const leanProducts = toLeanProductCache(products);
  const jsonString = JSON.stringify(leanProducts);
  
  const success = safeSetLocalStorage(STORAGE_KEYS.PRODUCTS, jsonString);
  if (success) {
    if (updatedAt) {
      safeSetLocalStorage(STORAGE_KEYS.PRODUCTS_UPDATED_AT, updatedAt);
    }
    safeSetLocalStorage(STORAGE_KEYS.PRODUCTS_LAST_FETCH, Date.now().toString());
  } else {
    // Fallback: Try saving ultra-lean minimal product list
    try {
      const ultraLean = leanProducts.map((p: any) => ({
        id: p.id,
        name: p.name,
        price: p.price,
        regularPrice: p.regularPrice,
        category: p.category,
        brand: p.brand,
        code: p.code,
        image: p.image,
        isPublished: p.isPublished,
        stock: p.stock,
        rating: p.rating,
        slug: p.slug
      }));
      safeSetLocalStorage(STORAGE_KEYS.PRODUCTS, JSON.stringify(ultraLean));
    } catch (e) {}
  }
  return success;
};
/** Category and subcategory slugs from a /category/<cat>/<sub>, /c/<cat>/<sub> or ?category= link. */
export const getCategorySlugsFromLocation = (
  pathname: string,
  search: string,
): { categorySlug: string; subcategorySlug: string } | null => {
  const params = new URLSearchParams(search || '');
  let categorySlug = params.get('category') || params.get('cat') || '';
  let subcategorySlug = params.get('subcategory') || params.get('sub') || '';
  const m = /^\/(?:category|c)\/([^/]+)(?:\/([^/]+))?/.exec(pathname || '');
  if (!categorySlug && m) {
    categorySlug = m[1] || '';
    if (m[2]) subcategorySlug = m[2];
  }
  return categorySlug ? { categorySlug, subcategorySlug } : null;
};

/**
 * Works out which category (and subcategory) a link points to on the very first render, so a
 * customer arriving from an ad sees the category straight away instead of the home page first.
 * Uses the saved category list when there is one, otherwise the category names of the products
 * that arrive with the page.
 */
export const resolveCategoryFromLocation = (
  pathname: string,
  search: string,
  categories: any[],
  products: any[],
): { category: string; subcategory: string } | null => {
  const slugs = getCategorySlugsFromLocation(pathname, search);
  if (!slugs) return null;
  let pool: any[] = Array.isArray(categories) ? categories.filter(Boolean) : [];
  if (pool.length === 0 && Array.isArray(products)) {
    const names = Array.from(
      new Set(products.map((p) => String(p?.category || '').trim()).filter(Boolean)),
    );
    pool = names.map((name) => ({ name, subcategories: [] }));
  }
  const matched = findCategoryBySlug(pool, slugs.categorySlug);
  if (!matched) return null;
  const category = typeof matched === 'string' ? matched : matched.name;
  const subcategory = slugs.subcategorySlug
    ? findSubcategoryFromProductsOrCategory(matched, slugs.subcategorySlug, products) || 'all'
    : 'all';
  return { category, subcategory };
};

/**
 * True only on the local dev server (Node), which has a few extra API routes
 * (/api/reviews, /api/ai-recommendations). The live PHP site does not, so calling them there
 * only produced 404s on every product page.
 */
export const hasNodeApi = (): boolean =>
  typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
