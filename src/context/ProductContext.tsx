import React, { createContext, useContext, useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Product, Category } from '../types';
import { findProductBySlugOrId, normalizeProducts, normalizeProduct, safeGetLocalStorage, slugify, resolveCategoryFromLocation } from '../utils/helpers';
import { STORAGE_KEYS, purgeLegacyCaches } from '../constants/data';

type ProductContextType = {
  activeCampaign: any;
  setActiveCampaign: any;
  campaigns: any;
  setCampaigns: any;
  selectedColor: any;
  setSelectedColor: any;
  categories: any;
  setCategories: any;
  products: any;
  setProducts: any;
  searchQuery: any;
  setSearchQuery: any;
  searchInput: any;
  setSearchInput: any;
  selectedCategory: any;
  setSelectedCategory: any;
  isTrendingFilterActive: any;
  setIsTrendingFilterActive: any;
  selectedBrand: any;
  setSelectedBrand: any;
  minPrice: any;
  setMinPrice: any;
  maxPrice: any;
  setMaxPrice: any;
  sortBy: any;
  setSortBy: any;
  trendingIndices: any;
  setTrendingIndices: any;
  activeTrendingSlot: any;
  setActiveTrendingSlot: any;
  selectedProduct: any;
  setSelectedProduct: any;
  isProductDetailsOpen: any;
  setIsProductDetailsOpen: any;
  flashSaleProducts: any;
  relatedProducts: any;
  filteredProducts: any;
  featuredProducts: any;
  newArrivals: any;
  brands: any;
  selectedSubcategory: any;
  setSelectedSubcategory: any;
  aiSearchProductIds: string[] | null;
  setAiSearchProductIds: any;
  isAiSearching: boolean;
  setIsAiSearching: any;
};

const ProductContext = createContext<ProductContextType | undefined>(undefined);

export function ProductProvider({ children }: { children: React.ReactNode }) {
  // Purge legacy generic cache keys on initialization to prevent other project contamination
  useEffect(() => {
    purgeLegacyCaches();
  }, []);

  // Campaign pages get the campaigns inside the page from the server (no wait for Firestore)
  const [campaigns, setCampaigns] = useState<any[]>(() => {
    const initial = typeof window !== 'undefined' ? (window as any).__INITIAL_CAMPAIGNS__ : null;
    return Array.isArray(initial) ? initial : [];
  });
  const [activeCampaign, setActiveCampaign] = useState<any | null>(null);
  const [selectedColor, setSelectedColor] = useState<string>('all');

  const [categories, setCategories] = useState<Category[]>(() => {
    try {
      purgeLegacyCaches();
      const cached = safeGetLocalStorage(STORAGE_KEYS.CATEGORIES);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });

  const [productsRaw, setProductsRaw] = useState<Product[]>(() => {
    try {
      purgeLegacyCaches();
      if (typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_PRODUCTS__) && (window as any).__INITIAL_PRODUCTS__.length > 0) {
        return normalizeProducts((window as any).__INITIAL_PRODUCTS__);
      }
      const cached = safeGetLocalStorage(STORAGE_KEYS.PRODUCTS);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return normalizeProducts(parsed);
        }
      }
      return [];
    } catch {
      return [];
    }
  });

  const setProducts = React.useCallback((updater: any) => {
    if (typeof updater === 'function') {
      setProductsRaw(prev => normalizeProducts(updater(prev)));
    } else {
      setProductsRaw(normalizeProducts(updater));
    }
  }, []);

  const products = productsRaw;

const [searchQuery, setSearchQuery] = useState("");

const [searchInput, setSearchInput] = useState("");

// A /category/... link (e.g. from an ad) opens that category on the very first render, without
// showing the home page first.
const [initialDeepLink] = useState(() => {
  try {
    if (typeof window === 'undefined') return null;
    return resolveCategoryFromLocation(window.location.pathname, window.location.search, categories, productsRaw);
  } catch {
    return null;
  }
});
const [selectedCategory, setSelectedCategory] = useState(initialDeepLink?.category || "all");
const [selectedSubcategory, setSelectedSubcategoryRaw] = useState(initialDeepLink?.subcategory || "all");
// When the category changes, the subcategory resets to "all" - unless a subcategory was chosen in the
// same step (e.g. Home -> "Winter Collection / Fashionable Koti" from the popup, or a deep link).
// Before, that reset silently threw the chosen subcategory away.
const subcategoryChosenAtRef = useRef(initialDeepLink && initialDeepLink.subcategory !== 'all' ? Date.now() : 0);
const setSelectedSubcategory = useCallback((value: any) => {
  subcategoryChosenAtRef.current = Date.now();
  setSelectedSubcategoryRaw(value);
}, []);

const previousCategoryRef = useRef(selectedCategory);
useEffect(() => {
  // Only when the category really changes (not on the first render, which would drop the
  // subcategory of a /category/<cat>/<sub> link).
  if (previousCategoryRef.current === selectedCategory) return;
  previousCategoryRef.current = selectedCategory;
  // chosen together with the category (same click) -> keep it
  if (Date.now() - subcategoryChosenAtRef.current < 300) return;
  setSelectedSubcategoryRaw("all");
}, [selectedCategory]);

const [isTrendingFilterActive, setIsTrendingFilterActive] = useState(false);

const [selectedBrand, setSelectedBrand] = useState("all");
  const [aiSearchProductIds, setAiSearchProductIds] = useState<string[] | null>(null);
  const [isAiSearching, setIsAiSearching] = useState(false);

const [minPrice, setMinPrice] = useState<number | "">("");

const [maxPrice, setMaxPrice] = useState<number | "">("");

const [sortBy, setSortBy] = useState<"newest" | "price_low" | "price_high" | "popularity">("newest");

const [trendingIndices, setTrendingIndices] = useState([0, 1, 2, 3]);

const [activeTrendingSlot, setActiveTrendingSlot] = useState(0);

const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

const [isProductDetailsOpen, setIsProductDetailsOpen] = useState(false);

const flashSaleProducts = useMemo(() => {
    return products.filter((p) => {
      if (!p.isFlashSale || p.deleted || !p.flashSaleEndDate) return false;
      if (p.isPublished === false) return false;
      return new Date(p.flashSaleEndDate).getTime() > Date.now();
    });
  }, [products]);

const relatedProducts = useMemo(() => {
    if (!selectedProduct) return [];
    
    const sameCategoryProducts = products.filter(
      (p) => (p.category || "").toLowerCase() === (selectedProduct.category || "").toLowerCase() && p.id !== selectedProduct.id && !p.deleted && p.isPublished !== false
    );
    
    const scoredProducts = sameCategoryProducts.map((p) => {
      let score = 0;
      if (p.brand && selectedProduct.brand && p.brand.toLowerCase() === selectedProduct.brand.toLowerCase()) score += 5;
      
      if (p.tags && selectedProduct.tags) {
        const pTags = p.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
        const sTags = selectedProduct.tags.split(',').map(t => t.trim().toLowerCase()).filter(Boolean);
        const sharedTags = pTags.filter(t => sTags.includes(t));
        score += sharedTags.length * 2;
      }
      
      score += (p.rating || 0) * 0.2;
      score += Math.min((p.likes || 0) * 0.01, 1);
      
      return { product: p, score };
    });
    
    scoredProducts.sort((a, b) => b.score - a.score);
    
    return scoredProducts.slice(0, 10).map(s => s.product);
  }, [selectedProduct, products]);

const filteredProducts = useMemo(() => {
    let result = [];
    const selCat = (selectedCategory || "all").trim().toLowerCase();
    const selSubcat = (selectedSubcategory || "all").trim().toLowerCase();
    const selBrand = (selectedBrand || "all").trim().toLowerCase();
    const q = (searchQuery || "").trim().toLowerCase();

    const isSearching = q.length > 0;

    if (activeCampaign) {
      // In campaign mode, we only show campaign products. 
      // We also apply current search/filter within the campaign context.
      result = products.filter((p) => {
        if (p.deleted || p.isPublished === false) return false;
        if (!activeCampaign.productIds.includes(p.id)) return false;
        
        const name = (p.name || "").toLowerCase();
        const category = (p.category || "").trim().toLowerCase();
        const subcategory = ((p as any).subcategory || "").trim().toLowerCase();
        const code = (p.code || "").toLowerCase();
        const brand = (p.brand || "").trim().toLowerCase();
        const tags = (p.tags || "").toLowerCase();
        const description = (p.description || "").toLowerCase();

        const keywordMatches =
          !isSearching ||
          name.includes(q) ||
          category.includes(q) ||
          subcategory.includes(q) ||
          code.includes(q) ||
          brand.includes(q) ||
          tags.includes(q) ||
          description.includes(q);

        const matchesSearch = aiSearchProductIds !== null
          ? (aiSearchProductIds.includes(p.id) || keywordMatches)
          : keywordMatches;

        const matchesCategory = isSearching || selCat === "all" || category === selCat || slugify(category) === slugify(selCat);
        const matchesSubcategory = isSearching || selSubcat === "all" || subcategory === selSubcat || slugify(subcategory) === slugify(selSubcat);
        const matchesBrand = isSearching || selBrand === "all" || brand === selBrand;
        const matchesColor =
          selectedColor === "all" || (p.colors && p.colors.includes(selectedColor));
        const matchesTrending = isSearching || !isTrendingFilterActive || p.isTrending;
        
        const price = Number(p.price) || 0;
        const matchesPrice = (minPrice === "" || price >= minPrice) && (maxPrice === "" || price <= maxPrice);
        return matchesSearch && matchesCategory && matchesSubcategory && matchesBrand && matchesColor && matchesTrending && matchesPrice;
      });
    } else {
      result = products.filter((p) => {
        if (p.deleted || p.isPublished === false) return false;
        const name = (p.name || "").toLowerCase();
        const category = (p.category || "").trim().toLowerCase();
        const subcategory = ((p as any).subcategory || "").trim().toLowerCase();
        const code = (p.code || "").toLowerCase();
        const brand = (p.brand || "").trim().toLowerCase();
        const tags = (p.tags || "").toLowerCase();
        const description = (p.description || "").toLowerCase();

        const keywordMatches =
          !isSearching ||
          name.includes(q) ||
          category.includes(q) ||
          subcategory.includes(q) ||
          code.includes(q) ||
          brand.includes(q) ||
          tags.includes(q) ||
          description.includes(q);

        const matchesSearch = aiSearchProductIds !== null
          ? (aiSearchProductIds.includes(p.id) || keywordMatches)
          : keywordMatches;

        const matchesCategory = isSearching || selCat === "all" || category === selCat || slugify(category) === slugify(selCat);
        const matchesSubcategory = isSearching || selSubcat === "all" || subcategory === selSubcat || slugify(subcategory) === slugify(selSubcat);
        const matchesBrand = isSearching || selBrand === "all" || brand === selBrand;
        const matchesColor =
          selectedColor === "all" || (p.colors && p.colors.includes(selectedColor));
        const matchesTrending = isSearching || !isTrendingFilterActive || p.isTrending;
        const price = Number(p.price) || 0;
        const matchesPrice = (minPrice === "" || price >= minPrice) && (maxPrice === "" || price <= maxPrice);
        return matchesSearch && matchesCategory && matchesSubcategory && matchesBrand && matchesColor && matchesTrending && matchesPrice;
      });
    }
    // Sorting logic
    return [...result].sort((a, b) => {
      if (sortBy === "price_low") return (Number(a.price) || 0) - (Number(b.price) || 0);
      if (sortBy === "price_high") return (Number(b.price) || 0) - (Number(a.price) || 0);
      if (sortBy === "popularity") {
        const ratingA = a.rating || 0;
        const ratingB = b.rating || 0;
        const likesA = a.likes || 0;
        const likesB = b.likes || 0;
        return (ratingB + likesB/10) - (ratingA + likesA/10);
      }
      
      // Default: newest arrivals
      const dateA = a.createdAt ? (typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() : a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0) : 0;
      const dateB = b.createdAt ? (typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() : b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0) : 0;
      return dateB - dateA;
    });
  }, [products, searchQuery, selectedCategory, selectedSubcategory, selectedBrand, selectedColor, activeCampaign, isTrendingFilterActive, minPrice, maxPrice, sortBy, aiSearchProductIds]);

const featuredProducts = useMemo(() => {
    return products.filter(p => !p.deleted && p.isTrending && p.isPublished !== false).slice(0, 10);
  }, [products]);

const newArrivals = useMemo(() => {
    return [...products]
      .filter(p => !p.deleted && p.isPublished !== false)
      .sort((a, b) => {
        const dateA = a.createdAt ? (typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() : a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0) : 0;
        const dateB = b.createdAt ? (typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() : b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0) : 0;
        return dateB - dateA;
      })
      .slice(0, 10);
  }, [products]);

const brands = useMemo(() => {
    const b = new Set<string>();
    products.forEach(p => {
      if (p.brand) b.add(p.brand);
    });
    return Array.from(b).sort();
  }, [products]);

  const value = {
    activeCampaign,
    setActiveCampaign,
    campaigns,
    setCampaigns,
    selectedColor,
    setSelectedColor,
    categories,
    setCategories,
    products,
    setProducts,
    searchQuery,
    setSearchQuery,
    searchInput,
    setSearchInput,
    selectedCategory,
    setSelectedCategory,
    isTrendingFilterActive,
    setIsTrendingFilterActive,
    selectedBrand,
    setSelectedBrand,
    minPrice,
    setMinPrice,
    maxPrice,
    setMaxPrice,
    sortBy,
    setSortBy,
    trendingIndices,
    setTrendingIndices,
    activeTrendingSlot,
    setActiveTrendingSlot,
    selectedProduct,
    setSelectedProduct,
    isProductDetailsOpen,
    setIsProductDetailsOpen,
    flashSaleProducts,
    relatedProducts,
    filteredProducts,
    featuredProducts,
    newArrivals,
    brands,
    selectedSubcategory,
    setSelectedSubcategory,
    aiSearchProductIds,
    setAiSearchProductIds,
    isAiSearching,
    setIsAiSearching,
  };

  return <ProductContext.Provider value={value}>{children}</ProductContext.Provider>;
}

export function useProductContext() {
  const context = useContext(ProductContext);
  if (context === undefined) {
    throw new Error('useProductContext must be used within a ProductProvider');
  }
  return context;
}
