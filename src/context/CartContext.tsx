import { findFreeDeliveryPair } from '../utils/freeDeliveryPartners';
import React, { createContext, useContext, useState, useMemo, useEffect, useCallback, MouseEvent } from 'react';
import { Product } from '../types';
import { trackAddToCart } from '../utils/tracking';

type CartContextType = {
  showToast: any;
  setShowToast: any;
  cartItems: any;
  setCartItems: any;
  cartCount: any;
  checkoutItems: any;
  setCheckoutItems: any;
  isCheckoutOpen: any;
  setIsCheckoutOpen: any;
  checkoutName: any;
  setCheckoutName: any;
  checkoutFirstName: any;
  setCheckoutFirstName: any;
  checkoutLastName: any;
  setCheckoutLastName: any;
  checkoutThana: any;
  setCheckoutThana: any;
  checkoutEmail: any;
  setCheckoutEmail: any;
  checkoutPhone: any;
  setCheckoutPhone: any;
  checkoutPhoneFocused: any;
  setCheckoutPhoneFocused: any;
  checkoutDistrict: any;
  setCheckoutDistrict: any;
  checkoutAddress: any;
  setCheckoutAddress: any;
  checkoutNote: any;
  setCheckoutNote: any;
  paymentMethod: any;
  setPaymentMethod: any;
  availableRewardPoints: any;
  setAvailableRewardPoints: any;
  isApplyingRewardPoints: any;
  setIsApplyingRewardPoints: any;
  checkoutDistrictSearch: any;
  setCheckoutDistrictSearch: any;
  isCheckoutDistrictOpen: any;
  setIsCheckoutDistrictOpen: any;
  appliedCoupon: any;
  setAppliedCoupon: any;
  deliveryArea: any;
  setDeliveryArea: any;
  addToCartInternal: any;
  addToCart: any;
  addToCheckout: any;
  updateQuantity: any;
  setQuantityDirect: any;
  removeItem: any;
  getProductPrice: any;
  getDeliveryCharge: any;
  calculateTotal: any;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
const [showToast, setShowToast] = useState(false);
const [deliveryArea, setDeliveryArea] = useState<"inside" | "outside">("inside");

const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);

const [paymentMethod, setPaymentMethod] = useState<
    "cod" | "bkash" | "nagad" | "rocket" | "bank" | "wallet"
  >("cod");

const [cartItems, setCartItems] = useState<
    {
      product: Product;
      quantity: number;
      color?: string;
      size?: string;
      variantImage?: string;
    }[]
  >(() => {
    try {
      const saved = localStorage.getItem("ishopbd_cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

const cartCount = useMemo(() => cartItems.reduce((acc, curr) => acc + curr.quantity, 0), [cartItems]);

const [checkoutItems, setCheckoutItems] = useState<
    {
      product: Product;
      quantity: number;
      color?: string;
      size?: string;
      variantImage?: string;
    }[]
  >([]);

const [checkoutPhone, setCheckoutPhone] = useState("");

const [checkoutName, setCheckoutName] = useState("");
const [checkoutFirstName, setCheckoutFirstName] = useState("");
const [checkoutLastName, setCheckoutLastName] = useState("");
const [checkoutThana, setCheckoutThana] = useState("");
const [checkoutEmail, setCheckoutEmail] = useState("");

const [checkoutDistrict, setCheckoutDistrict] = useState("");

const [checkoutAddress, setCheckoutAddress] = useState("");

const [checkoutNote, setCheckoutNote] = useState("");

const [checkoutPhoneFocused, setCheckoutPhoneFocused] = useState(false);

const [isCheckoutDistrictOpen, setIsCheckoutDistrictOpen] = useState(false);

const [checkoutDistrictSearch, setCheckoutDistrictSearch] = useState("");

const [availableRewardPoints, setAvailableRewardPoints] = useState(0);

const [isApplyingRewardPoints, setIsApplyingRewardPoints] = useState(false);

const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

const addToCartInternal = useCallback((product: Product, color?: string, size?: string, quantity: number = 1, wholesaleSizes?: Record<string, number>) => {
    const itemsToAdd: { color?: string, size?: string, quantity: number }[] = [];
    
    const isWholesale = wholesaleSizes && Object.keys(wholesaleSizes).length > 0;
    if (isWholesale) {
      Object.entries(wholesaleSizes!).forEach(([s, q]) => {
        if (q > 0) {
          itemsToAdd.push({ color, size: s, quantity: q });
        }
      });
    } else {
      itemsToAdd.push({ color, size, quantity });
    }
    setCartItems((prev) => {
      let nextCart = [...prev];
      itemsToAdd.forEach(itemInfo => {
        const variant = product.variants?.find((v) => (v.name || "") === (itemInfo.color || "") && (itemInfo.size ? (v.size || "") === (itemInfo.size || "") : true));
        const variantImage = variant?.image || product.image;
        const existingIdx = nextCart.findIndex(
          (item) =>
            item.product.id === product.id &&
            (item.color === itemInfo.color || (!item.color && !itemInfo.color)) &&
            (item.size === itemInfo.size || (!item.size && !itemInfo.size)),
        );
        if (existingIdx > -1) {
          nextCart[existingIdx] = { 
            ...nextCart[existingIdx], 
            quantity: nextCart[existingIdx].quantity + itemInfo.quantity 
          };
        } else {
          nextCart.push({ product, quantity: itemInfo.quantity, color: itemInfo.color, size: itemInfo.size, variantImage });
        }
      });
      return nextCart;
    });
    itemsToAdd.forEach((itemInfo) => {
      trackAddToCart({
        id: product.id,
        name: product.name,
        price: Number(product.price || 0),
        quantity: itemInfo.quantity,
        category: product.category,
        brand: product.brand,
      });
    });
    setShowToast(true);
    setTimeout(() => setShowToast(false), 2000);
  }, []);

/** Adds a product to the open checkout (and to the cart when the checkout is the cart). */
const addToCheckout = (product: Product, color?: string, size?: string, quantity: number = 1) => {
    const line = { product, quantity, color, size, variantImage: product.variants?.find((v) => (v.name || '') === (color || ''))?.image || product.image };
    const isCartCheckout = cartItems.length > 0 &&
                           checkoutItems.length === cartItems.length &&
                           checkoutItems.every((item, idx) =>
                             item.product.id === cartItems[idx].product.id &&
                             item.quantity === cartItems[idx].quantity &&
                             item.color === cartItems[idx].color &&
                             item.size === cartItems[idx].size
                           );
    if (isCartCheckout) setCartItems((prev) => [...prev, line as any]);
    setCheckoutItems((prev: any[]) => [...prev, line]);
    trackAddToCart({ id: product.id, name: product.name, price: Number(product.price || 0), quantity, category: product.category, brand: product.brand });
  };

const addToCart = useCallback((e: MouseEvent, product: Product) => {
    e.stopPropagation();
    // Default to first variant name/size, then first color, then undefined
    const firstVariant = product.variants && product.variants.length > 0 ? product.variants[0] : null;
    const defaultColor =
      firstVariant ? firstVariant.name : (product.colors && product.colors.length > 0 ? product.colors[0] : undefined);
    const defaultSize = firstVariant ? firstVariant.size : undefined;
    
    addToCartInternal(product, defaultColor, defaultSize, 1);
  }, [addToCartInternal]);

const updateQuantity = (productId: string, delta: number, color?: string, size?: string) => {
    const updateFn = (items: any[]) =>
      items.map((item) =>
        item.product.id === productId &&
        (item.color === color || (!item.color && !color)) &&
        (item.size === size || (!item.size && !size))
          ? { ...item, quantity: Math.max(1, item.quantity + delta) }
          : item,
      );

    const isCartCheckout = cartItems.length > 0 && 
                           checkoutItems.length === cartItems.length && 
                           checkoutItems.every((item, idx) => 
                             item.product.id === cartItems[idx].product.id &&
                             item.quantity === cartItems[idx].quantity &&
                             item.color === cartItems[idx].color &&
                             item.size === cartItems[idx].size
                           );

    if (isCartCheckout || !isCheckoutOpen) {
      setCartItems(updateFn);
    }
    setCheckoutItems(updateFn);
  };

const setQuantityDirect = (productId: string, qty: number, color?: string, size?: string) => {
    const updateFn = (items: any[]) =>
      items.map((item) =>
        item.product.id === productId &&
        (item.color === color || (!item.color && !color)) &&
        (item.size === size || (!item.size && !size))
          ? { ...item, quantity: Math.max(1, qty) }
          : item,
      );

    const isCartCheckout = cartItems.length > 0 && 
                           checkoutItems.length === cartItems.length && 
                           checkoutItems.every((item, idx) => 
                             item.product.id === cartItems[idx].product.id &&
                             item.quantity === cartItems[idx].quantity &&
                             item.color === cartItems[idx].color &&
                             item.size === cartItems[idx].size
                           );

    if (isCartCheckout || !isCheckoutOpen) {
      setCartItems(updateFn);
    }
    setCheckoutItems(updateFn);
  };

const removeItem = (productId: string, color?: string, size?: string) => {
    const removeFn = (items: any[]) =>
      items.filter(
        (item) =>
          !(
            item.product.id === productId &&
            (item.color === color || (!item.color && !color)) &&
            (item.size === size || (!item.size && !size))
          ),
      );

    const isCartCheckout = cartItems.length > 0 && 
                           checkoutItems.length === cartItems.length && 
                           checkoutItems.every((item, idx) => 
                             item.product.id === cartItems[idx].product.id &&
                             item.quantity === cartItems[idx].quantity &&
                             item.color === cartItems[idx].color &&
                             item.size === cartItems[idx].size
                           );

    if (isCartCheckout || !isCheckoutOpen) {
      setCartItems(removeFn);
    }
    setCheckoutItems((prev) => {
      const updated = removeFn(prev);
      if (updated.length === 0) setIsCheckoutOpen(false);
      return updated;
    });
  };

const getProductPrice = (product: Product | undefined, quantity: number) => {
    if (!product) return 0;
    if (product.wholesaleTiers && product.wholesaleTiers.length > 0) {
      // Sort tiers by minQty descending
      const sortedTiers = [...product.wholesaleTiers].sort((a, b) => b.minQty - a.minQty);
      const tier = sortedTiers.find(t => quantity >= t.minQty);
      if (tier) return tier.price;
    }
    return product.price;
  };

const getDeliveryCharge = (items: any[], area: string, coupon: any) => {
    if (coupon) return 0;
    if (items && items.some((item: any) => item.product?.isFreeDelivery)) return 0;
    // "Order together" partner products in one order: free delivery everywhere
    if (findFreeDeliveryPair(items)) return 0;

    // Custom product-level fixed delivery charge (applicable nationwide)
    const customChargeItems = (items || []).filter(
      (item: any) =>
        item.product?.deliveryCharge !== undefined &&
        item.product?.deliveryCharge !== null &&
        item.product?.deliveryCharge !== '' &&
        !isNaN(Number(item.product?.deliveryCharge)) &&
        Number(item.product?.deliveryCharge) > 0
    );

    let baseCharge = 0;
    if (customChargeItems.length > 0) {
      baseCharge = Math.max(...customChargeItems.map((item: any) => Number(item.product.deliveryCharge)));
    } else {
      // Default standard rates: 70 BDT inside Dhaka, 130 BDT outside Dhaka
      baseCharge = (area === 'inside' || area === 'dhaka') ? 70 : 130;
    }

    // Weight calculation: first 1 kg is covered by baseCharge.
    // Beyond 1 kg: for every additional kg or partial fraction (e.g. 1.1 kg, 1.5 kg -> ceil(weight - 1)), add 20 BDT per kg.
    const totalWeight = (items || []).reduce((acc: number, item: any) => {
      let w = Number(item.product?.weight || 0);
      if (w > 50) {
        // If weight > 50, it is in grams (e.g. 500g, 800g) -> convert to kg
        w = w / 1000;
      }
      return acc + (w * (Number(item.quantity) || 1));
    }, 0);

    let extraCharge = 0;
    if (totalWeight > 1) {
      const extraKg = Math.ceil(totalWeight - 1);
      extraCharge = extraKg * 20;
    }

    return baseCharge + extraCharge;
  };

  const calculateTotal = () => {
    const subtotal = checkoutItems.reduce(
      (total, item) => total + getProductPrice(item.product, item.quantity) * item.quantity,
      0,
    );
    if (!isCheckoutOpen) return subtotal;
    const deliveryCharge = getDeliveryCharge(checkoutItems, deliveryArea, appliedCoupon);
    return subtotal + deliveryCharge;
  };

useEffect(() => {
    try {
      localStorage.setItem("ishopbd_cart", JSON.stringify(cartItems));
    } catch (e) {
      if (e instanceof DOMException && (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
        // Storage full â€” clear non-critical keys and retry
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key !== "ishopbd_cart" && key !== "ishopbd_user") {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
        try {
          localStorage.setItem("ishopbd_cart", JSON.stringify(cartItems));
        } catch {
          // If still fails, store minimal cart (only ids + qty)
          const minimalCart = cartItems.map(({ id, quantity, color, size }) => ({ id, quantity, color, size }));
          try { localStorage.setItem("ishopbd_cart", JSON.stringify(minimalCart)); } catch { /* ignore */ }
        }
      }
    }
  }, [cartItems]);

  const value = {
    showToast,
    setShowToast,
    cartItems,
    setCartItems,
    cartCount,
    checkoutItems,
    setCheckoutItems,
    isCheckoutOpen,
    setIsCheckoutOpen,
    checkoutName,
    setCheckoutName,
    checkoutFirstName,
    setCheckoutFirstName,
    checkoutLastName,
    setCheckoutLastName,
    checkoutThana,
    setCheckoutThana,
    checkoutEmail,
    setCheckoutEmail,
    checkoutPhone,
    setCheckoutPhone,
    checkoutPhoneFocused,
    setCheckoutPhoneFocused,
    checkoutDistrict,
    setCheckoutDistrict,
    checkoutAddress,
    setCheckoutAddress,
    checkoutNote,
    setCheckoutNote,
    paymentMethod,
    setPaymentMethod,
    availableRewardPoints,
    setAvailableRewardPoints,
    isApplyingRewardPoints,
    setIsApplyingRewardPoints,
    checkoutDistrictSearch,
    setCheckoutDistrictSearch,
    isCheckoutDistrictOpen,
    setIsCheckoutDistrictOpen,
    appliedCoupon,
    setAppliedCoupon,
    deliveryArea,
    setDeliveryArea,
    addToCartInternal,
    addToCart,
    addToCheckout,
    updateQuantity,
    setQuantityDirect,
    removeItem,
    getProductPrice,
    getDeliveryCharge,
    calculateTotal,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCartContext() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCartContext must be used within a CartProvider');
  }
  return context;
}
