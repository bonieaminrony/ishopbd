import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  lazy,
  Suspense,
  MouseEvent,
  FormEvent,
  ChangeEvent,
} from "react";
import axios from 'axios';
import ShopList from './components/ShopList';
import { getPaymentInfo, paymentFields, PaymentUpdate } from "./utils/paymentStatus";
import { deleteIncomplete, orderPlacedAfterDraft } from "./utils/incompleteArchive";
import { confirmAnotherOrder, rememberPlacedOrder } from "./utils/duplicateOrders";
import { useAdminCoupons } from "./utils/adminCoupons";
import { policyFromPath, policyPath } from "./utils/policies";
import { OrderRejectedError, placeOrderOnServer } from "./utils/placeOrder";

/** Reward points at checkout (1 point per ৳100 delivered, 1 point = ৳1 off). Off for now. */
const REWARD_POINTS_ENABLED = false;
import { orderPriceProblems } from "./utils/orderPriceCheck";
import { lookupCoupon, checkCouponCode, couponApplies, couponDeliveryCharge, couponDiscount, couponLabel, currentCoupon, Coupon } from "./utils/coupons";
import {
  initTracking,
  trackViewContent,
  trackAddToWishlist,
  trackInitiateCheckout,
  trackConfirmedOrderPurchase,
  trackSearch,
  trackContact,
  getStoredAttribution,
  getOrderTrackingSignals,
  trackPlatformVisit,
  detectTrafficSource,
  trackProductView,
} from './utils/tracking';
import { getAdminAuthHeaders } from './utils/adminAuth';
import { findMatchingAdminRecord, resolveAdminAccess } from './utils/adminRole';
import { persistCustomerOrderSafely } from './utils/checkoutOrder';
import { reconcileOrderStock, orderNeedsStockSync, STOCK_LEDGER_CONFIG } from './utils/stockLedger';
import { isDashboardPath, dashboardTabFromPath, dashboardPathForTab } from './utils/dashboardRoute';
import { orderImageRef, slimVariants, slimColorsSizes, approxDocBytes, ORDER_DOC_SAFE_BYTES } from './utils/orderSnapshot';
import { prepareCampaignForSave, campaignLink } from './utils/campaign';
import { cleanSizeRows } from './utils/sizeGuide';
import { applySeo, buildCategorySeo, buildHomeSeo, buildPrivateSeo, buildProductSeo } from './seo/seo';
import type { CompleteIncompleteOrderPayload } from './components/admin/IncompleteOrderModal';
import {
  CourierFraudReport,
  getCourierReportForPhone,
  normalizeBdPhone,
  parseClientCourierFraudReport,
  selectAutoCheckCandidatePhones,
} from './utils/courierDisplay';

// Dynamic Code-Splitting for Heavy / Secondary Modals
const ProductDetails = lazy(() => import('./components/ProductDetails'));
const CheckoutModal = lazy(() => import('./components/CheckoutModal'));
const FilterMenuModal = lazy(() => import('./components/FilterMenuModal'));
const InlineDistrictModal = lazy(() => import('./components/InlineDistrictModal'));
const AdminPanel = lazy(() => import('./components/AdminPanel'));
const TrackingModal = lazy(() => import('./components/TrackingModal'));
const ChatModal = lazy(() => import('./components/ChatModal'));
const CourierHistoryModal = lazy(() => import('./components/CourierHistoryModal'));
const AppDownloadModal = lazy(() => import('./components/AppDownloadModal'));
const AuthModal = lazy(() => import('./components/AuthModal'));
const DepositModal = lazy(() => import('./components/DepositModal'));
const MultiOrderSelectionModal = lazy(() => import('./components/MultiOrderSelectionModal'));
const NotifModal = lazy(() => import('./components/NotifModal'));
const DeliveryInfoModal = lazy(() => import('./components/DeliveryInfoModal'));
const LangModal = lazy(() => import('./components/LangModal'));
const PolicyModal = lazy(() => import('./components/PolicyModal'));
const CartDrawerModal = lazy(() => import('./components/CartDrawerModal'));
const AdminPasswordModal = lazy(() => import('./components/AdminPasswordModal'));
const ProfileModal = lazy(() => import('./components/ProfileModal'));
const OrderDetailsModal = lazy(() => import('./components/OrderDetailsModal'));
const ReceiptModal = lazy(() => import('./components/ReceiptModal'));
const LandingPageEditorModal = lazy(() => import('./components/LandingPageEditorModal'));
const MobileCategoryDrawer = lazy(() => import('./components/MobileCategoryDrawer').then(m => ({ default: m.MobileCategoryDrawer })));
const LandingPageView = lazy(() => import('./components/LandingPageView'));
import SiteFooter from './components/SiteFooter';
import { printOrderInvoice, printBulkOrderStickers, downloadOrdersCSV } from './utils/adminExports';
import { MobileBottomNav } from './components/MobileBottomNav';
import { Moon, Sun, PackageOpen } from "lucide-react";
import {Edit3,
  Printer,
  Receipt,
  
  Search,
  ShoppingCart,
  User,
  Menu,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Phone,
  Facebook,
  CreditCard,
  Heart,
  TrendingUp,
  Award,
  Plus,
  Minus,
  Eye,
  EyeOff,
  LayoutGrid,
  Truck,
  ShieldCheck,
  LayoutDashboard,
  Zap,
  ShoppingBag,
  X,
  Send,
  Mic,
  Image as ImageIcon,
  Square,
  Paperclip,
  Camera,
  StopCircle,
  Headset,
  Wallet,
  LogOut,
  History,
  ArrowRight,
  ArrowLeft,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCcw,
  CheckCircle2,
  Check,
  AlertCircle,
  AlertTriangle,
  Gift,
  PlusCircle,
  Landmark,
  Trash2,
  Users,
  MapPin,
  Navigation,
  Database,
  Key,
  Edit,
  Upload,
  Star,
  Share2,
  XCircle,
  Clock,
  Calendar,
  CheckCircle,
  MessageSquare,
  Languages,
  CircleDot,
  Copy,
  Bell,
  Info,
  ThumbsUp,
  Home,
  MessageCircle,
  Edit2,
  Tag,
  Layout,
  Package,
  Save,
  Download,
  Loader2,
  LayoutTemplate,
  Ban,
  UserCheck,
  List,
  Box,
  MoreVertical
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Product, Category, AdminUser, Review, Campaign, Expense } from "./types.ts";
import { ImageCarousel } from "./components/ui/ImageCarousel";
// GoogleGenAI removed - server-side only SDK, use /api/chat endpoint instead
import {
  auth,
  db,
  googleProvider,
  facebookProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
  getDocFromServer,
  collection,
  collectionGroup,
  query,
  where,
  getDocs,
  deleteDoc,
  serverTimestamp,
  updateDoc,
  addDoc,
  increment,
  orderBy,
  runTransaction,
  handleFirestoreError,
  OperationType,
  arrayUnion,
  arrayRemove,
  limit,
  DocumentReference,
  requestPushPermission,
} from "./lib/firebase";
// Mock Data in Bengali - Gadget Focused (Moved to state for dynamic loading)
import { districtThanaMap, ALL_DISTRICTS, DEFAULT_CATEGORIES as default_categories, DEFAULT_PRODUCTS as default_products, DEFAULT_BANNERS as banners, BENGALI_FONTS, STORAGE_KEYS, purgeLegacyCaches } from './constants/data';
import { ProductSkeleton } from './components/ProductSkeleton';
import { ProductCard } from './components/ProductCard';
import ZoomableImage from './components/ui/ZoomableImage';
import toast, { Toaster } from 'react-hot-toast';
import { hasNodeApi, getOrderLocalDateString, formatOrderGroupDate, toBengaliNumber, getYouTubeEmbedUrl, cleanLatex, sumValues, getProductPath, getProductIdFromUrl, findProductBySlugOrId, slugify, getCategoryPath, getCategorySlug, findCategoryBySlug, getCategorySlugsFromLocation, findSubcategoryBySlug, findSubcategoryFromProductsOrCategory, saveProductsToCache, safeSetLocalStorage, safeGetLocalStorage, restoreProxyImages } from './utils/helpers';
import { FlashSaleCountdown } from './components/FlashSaleCountdown';
import { useUIContext } from './context/UIContext';
import { useAuthContext } from './context/AuthContext';
import { useCartContext } from "./context/CartContext";
import { useProductContext } from "./context/ProductContext";
import { typingBdPhone, toLocalBdMobile, BD_PHONE_ERROR } from "./utils/bdPhone";
import { clearCampaignsServerCopy } from "./utils/campaign";
import { setFreeDeliveryCatalog, freeDeliveryOfferNote, partnerIdsOf, partnerLinkUpdates } from "./utils/freeDeliveryPartners";
import FreeDeliveryPartnerOffer from "./components/FreeDeliveryPartnerOffer";
import { cleanLegacyDistrict } from './utils/orderDistrict';


// Notification sound URL
const NOTIF_SOUND_URL = "https://assets.mixkit.co/active_storage/sfx/2874/2874-preview.mp3";
const notifyAdminsOnNewOrder = async (orderId: string, total: number) => {
  try {
    const q = query(collection(db, "users"), where("isAdmin", "==", true));
    const querySnapshot = await getDocs(q);
    const adminTokens: string[] = [];
    querySnapshot.forEach((doc) => {
      const data = doc.data();
      if (data.fcmToken) adminTokens.push(data.fcmToken);
    });
    
    adminTokens.forEach(token => {
      fetch("/api/send-push", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          title: "নতুন অর্ডার এসেছে!",
          body: `অর্ডার #${String(orderId).slice(-6).toUpperCase()} - ৳${total}`,
          link: "/admin"
        })
      }).catch(() => {});
    });
  } catch (err) {
    console.warn("Failed to notify admins:", err);
  }
};

const compressImageFile = async (file: File, options: any) => {
  const imageCompression = (await import('browser-image-compression')).default;
  return imageCompression(file, options);
};

function App() {














  const urlParams = new URLSearchParams(window.location.search);
  const { isQuotaExceeded, setIsQuotaExceeded, adminReplyingTo, setAdminReplyingTo, chatReplyingTo, setChatReplyingTo, isProfileOpen, setIsProfileOpen, profileTab, setProfileTab, activePolicy, setActivePolicy } = useUIContext();
    const { showToast, setShowToast, cartItems, setCartItems, cartCount, checkoutItems, setCheckoutItems, isCheckoutOpen, setIsCheckoutOpen, checkoutName, setCheckoutName, checkoutPhone, setCheckoutPhone, checkoutPhoneFocused, setCheckoutPhoneFocused, checkoutDistrict, setCheckoutDistrict, checkoutAddress, setCheckoutAddress, checkoutNote, setCheckoutNote, paymentMethod, setPaymentMethod, availableRewardPoints, setAvailableRewardPoints, isApplyingRewardPoints, setIsApplyingRewardPoints, checkoutDistrictSearch, setCheckoutDistrictSearch, isCheckoutDistrictOpen, setIsCheckoutDistrictOpen, appliedCoupon, setAppliedCoupon, deliveryArea, setDeliveryArea, addToCartInternal, addToCart, addToCheckout, updateQuantity, setQuantityDirect, removeItem, getProductPrice, getDeliveryCharge, calculateTotal, checkoutFirstName, setCheckoutFirstName, checkoutLastName, setCheckoutLastName, checkoutThana, setCheckoutThana, checkoutEmail, setCheckoutEmail } = useCartContext();
        const { activeCampaign, setActiveCampaign, campaigns, setCampaigns, selectedColor, setSelectedColor, categories, setCategories, products, setProducts, searchQuery, setSearchQuery, searchInput, setSearchInput, selectedCategory, setSelectedCategory, isTrendingFilterActive, setIsTrendingFilterActive, selectedBrand, setSelectedBrand, minPrice, setMinPrice, maxPrice, setMaxPrice, sortBy, setSortBy, trendingIndices, setTrendingIndices, activeTrendingSlot, setActiveTrendingSlot, selectedProduct, setSelectedProduct, isProductDetailsOpen, setIsProductDetailsOpen, flashSaleProducts, relatedProducts, filteredProducts, featuredProducts, newArrivals, brands, selectedSubcategory, setSelectedSubcategory, aiSearchProductIds, setAiSearchProductIds, isAiSearching, setIsAiSearching } = useProductContext();
  // Latest products for the "order together, free delivery" offer (filled during render so it is ready at once)
  useMemo(() => setFreeDeliveryCatalog(products), [products]);

    const [inlineOrderDistrict, setInlineOrderDistrict] = useState("");

    const [inlineOrderThana, setInlineOrderThana] = useState("");

    const [inlineOrderArea, setInlineOrderArea] = useState<"inside" | "outside">("inside");

    const [inlineOrderAddress, setInlineOrderAddress] = useState("");

    const [inlineOrderName, setInlineOrderName] = useState("");

    const [inlineOrderPhone, setInlineOrderPhone] = useState("");

    const [inlineOrderNote, setInlineOrderNote] = useState("");
    // Free-delivery partner products added in the product page order form (one each)
    const [inlinePartnerLines, setInlinePartnerLines] = useState<any[]>([]);

    const [isInlineOrderProcessing, setIsInlineOrderProcessing] = useState(false);

    const [inlineOrderSuccess, setInlineOrderSuccess] = useState(false);

    const [isTrackingOpen, setIsTrackingOpen] = useState(false);

    const [trackingInput, setTrackingInput] = useState("");

    const [trackingResult, setTrackingResult] = useState<any>(null);

    const [isTrackingLoading, setIsTrackingLoading] = useState(false);

    const [trackingError, setTrackingError] = useState("");

    const handleTrackOrder = async (searchOverride?: string) => {
        const rawInput = (typeof searchOverride === "string" && searchOverride.trim()) ? searchOverride.trim() : trackingInput.trim();
        if (!rawInput) return;
        setIsTrackingLoading(true);
        setTrackingError("");
        setTrackingResult(null);

        try {
          const ordersRef = collection(db, "orders");
          
          // Normalize Bengali numerals to English digits and clean prefixes
          const normalizedInput = rawInput
            .replace(/[০-৯]/g, (d: string) => "০১২৩৪৫৬৭৮৯".indexOf(d).toString())
            .trim();
          const searchVal = normalizedInput.replace(/^[#\s]+/, "").trim();
          const searchValUpper = searchVal.toUpperCase();
          let foundOrder: any = null;

          // 1. Fast in-memory lookup from orderHistory if available
          if (Array.isArray(orderHistory) && orderHistory.length > 0) {
            const memoryMatch = orderHistory.find((o: any) => {
              if (searchVal.startsWith("01") || searchVal.startsWith("+8801") || searchVal.startsWith("8801")) {
                const cleanInputPhone = searchVal.replace(/\D/g, "");
                const cleanOrderPhone = String(o.customerPhone || "").replace(/\D/g, "");
                return cleanOrderPhone.endsWith(cleanInputPhone) || cleanInputPhone.endsWith(cleanOrderPhone);
              }
              const sId = String(o.shortId || "").toUpperCase();
              const oId = String(o.orderId || "").toUpperCase();
              const docId = String(o.id || "").toUpperCase();
              const cTrack = String(o.couriers?.trackingId || "").toUpperCase();
              const cCons = String(o.couriers?.consignmentId || "").toUpperCase();

              return (
                sId === searchValUpper ||
                oId === searchValUpper ||
                docId === searchValUpper ||
                oId.endsWith(searchValUpper) ||
                docId.endsWith(searchValUpper) ||
                cTrack === searchValUpper ||
                cCons === searchValUpper
              );
            });
            if (memoryMatch) {
              foundOrder = { ...memoryMatch };
            }
          }

          // 2. Query Firestore if not found in memory
          if (!foundOrder) {
            if (searchVal.startsWith("01") || searchVal.startsWith("+8801") || searchVal.startsWith("8801")) {
              const cleanPhone = searchVal.replace(/^\+?88/, "");
              const phoneQueries = [
                query(ordersRef, where("customerPhone", "==", cleanPhone)),
                query(ordersRef, where("customerPhone", "==", "+88" + cleanPhone)),
                query(ordersRef, where("customerPhone", "==", searchVal))
              ];

              for (const pq of phoneQueries) {
                const snap = await getDocs(pq);
                if (!snap.empty) {
                  const orders = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                  orders.sort((a: any, b: any) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
                  foundOrder = orders[0];
                  break;
                }
              }
            } else {
              // 2a. Direct doc ID lookup
              try {
                const directDocRef = doc(db, "orders", searchVal);
                const directDocSnap = await getDoc(directDocRef);
                if (directDocSnap.exists()) {
                  foundOrder = { id: directDocSnap.id, ...directDocSnap.data() };
                }
              } catch (e) {}

              // 2b. Check indexed shortId
              if (!foundOrder) {
                const q = query(ordersRef, where("shortId", "==", searchValUpper));
                const snapshot = await getDocs(q);
                if (!snapshot.empty) {
                  const orders = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                  orders.sort((a: any, b: any) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
                  foundOrder = orders[0];
                }
              }

              // 2c. Check indexed orderId
              if (!foundOrder) {
                const qFull = query(ordersRef, where("orderId", "==", searchVal));
                const snapFull = await getDocs(qFull);
                if (!snapFull.empty) {
                  const ordersFull = snapFull.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                  foundOrder = ordersFull[0];
                }
              }

              // 2d. Check displayId
              if (!foundOrder) {
                const qDisplay = query(ordersRef, where("displayId", "==", searchVal));
                const snapDisplay = await getDocs(qDisplay);
                if (!snapDisplay.empty) {
                  const ordersDisplay = snapDisplay.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                  foundOrder = ordersDisplay[0];
                }
              }

              // 2e. Check courier tracking ID & consignment ID across fields
              if (!foundOrder) {
                const courierQueries = [
                  query(ordersRef, where("couriers.trackingId", "==", searchVal)),
                  query(ordersRef, where("couriers.consignmentId", "==", searchVal)),
                  query(ordersRef, where("courierTrackingId", "==", searchVal)),
                  query(ordersRef, where("courierConsignmentId", "==", searchVal)),
                  query(ordersRef, where("trackingId", "==", searchVal))
                ];
                for (const cq of courierQueries) {
                  try {
                    const snapC = await getDocs(cq);
                    if (!snapC.empty) {
                      foundOrder = { id: snapC.docs[0].id, ...snapC.docs[0].data() };
                      break;
                    }
                  } catch (e) {}
                }
              }

              // 2f. Fallback Scan: Search recent orders for suffix / short ID matches
              // (Ensures older orders or orders without explicit shortId field in DB are found when searched by 6-digit shortId)
              if (!foundOrder && searchVal.length >= 4) {
                try {
                  const qRecent = query(ordersRef, orderBy("createdAt", "desc"), limit(300));
                  const snapRecent = await getDocs(qRecent);
                  const matchedDoc = snapRecent.docs.find(d => {
                    const data = d.data() as any;
                    const docId = String(d.id || "").toUpperCase();
                    const oId = String(data.orderId || "").toUpperCase();
                    const sId = String(data.shortId || "").toUpperCase();
                    const cTrack = String(data.couriers?.trackingId || "").toUpperCase();
                    const cCons = String(data.couriers?.consignmentId || "").toUpperCase();

                    return (
                      sId === searchValUpper ||
                      docId === searchValUpper ||
                      oId === searchValUpper ||
                      docId.endsWith(searchValUpper) ||
                      oId.endsWith(searchValUpper) ||
                      cTrack === searchValUpper ||
                      cCons === searchValUpper ||
                      docId.slice(-6) === searchValUpper ||
                      oId.slice(-6) === searchValUpper
                    );
                  });
                  if (matchedDoc) {
                    foundOrder = { id: matchedDoc.id, ...matchedDoc.data() };
                  }
                } catch (errFallback) {
                  console.warn("Tracking fallback scan error:", errFallback);
                }
              }

              // 2g. Direct Steadfast Live Tracking Fallback: Check Steadfast API directly by Consignment ID or Tracking Code
              if (!foundOrder && searchVal.length >= 4) {
                try {
                  const directSfRes = await fetch(`/api/steadfast-status?id=${encodeURIComponent(searchVal)}`);
                  const directSfData = await directSfRes.json();
                  if (directSfData.success && directSfData.data && directSfData.data.delivery_status) {
                    const sfRaw = directSfData.data;
                    foundOrder = {
                      id: sfRaw.consignment_id ? String(sfRaw.consignment_id) : searchVal,
                      orderId: sfRaw.invoice || sfRaw.consignment_id || searchVal,
                      shortId: String(searchVal).slice(-6).toUpperCase(),
                      status: sfRaw.delivery_status,
                      steadfastStatus: sfRaw.delivery_status,
                      courierStatus: sfRaw.delivery_status,
                      courierHubName: sfRaw.hub_name,
                      couriers: {
                        service: "Steadfast",
                        trackingId: sfRaw.tracking_code || searchVal,
                        consignmentId: sfRaw.consignment_id ? String(sfRaw.consignment_id) : searchVal,
                      },
                      customerName: sfRaw.recipient_name || "সম্মানিত গ্রাহক",
                      customerPhone: sfRaw.recipient_phone || "",
                      address: sfRaw.recipient_address || "বাংলাদেশ",
                      total: sfRaw.cod_amount || 0,
                      paymentMethod: "COD",
                      createdAt: new Date(),
                      items: []
                    };
                  }
                } catch (errDirectSf) {
                  console.warn("Direct Steadfast status fallback error:", errDirectSf);
                }
              }
            }
          }

          if (!foundOrder) {
            setTrackingError("অর্ডার বা ট্র্যাকিং তথ্য পাওয়া যায়নি। সঠিক ফোন নম্বর, অর্ডার আইডি বা কুরিয়ার ট্র্যাকিং কোড দিন।");
            setIsTrackingLoading(false);
            return;
          }

          const order = {
            ...foundOrder,
            shortId: foundOrder.shortId || String(foundOrder.orderId || foundOrder.id).slice(-6).toUpperCase()
          };

          const resolvedCourierTrackId =
            order.couriers?.trackingId ||
            order.courierTrackingId ||
            order.trackingId ||
            order.couriers?.consignmentId ||
            order.courierConsignmentId;
          const resolvedCourierSvc = (
            order.couriers?.service ||
            order.courierName ||
            (order.pathaoStatus ? "Pathao" : "Steadfast")
          ).toLowerCase();

          if (resolvedCourierTrackId && resolvedCourierSvc.includes("steadfast")) {
            try {
              // API keys are kept server-side; proxy handles auth
              const response = await fetch(`/api/steadfast-status?id=${encodeURIComponent(resolvedCourierTrackId)}`);
              const data = await response.json();
              if (data.success && data.data && data.data.delivery_status) {
                 setTrackingResult({
                   ...order,
                   steadfastStatus: data.data.delivery_status,
                   courierHubName: data.data.hub_name || order.courierHubName,
                   steadfastTrackingMessage: data.data.tracking_message || data.data.note
                 });
              } else {
                 setTrackingResult({ ...order, steadfastStatus: order.steadfastStatus || order.courierStatus || "Steadfast এ খোঁজ পাওয়া যায়নি" });
              }
            } catch (e) {
              setTrackingResult({ ...order, steadfastStatus: order.steadfastStatus || order.courierStatus || "Failed to fetch status" });
            }
          } else if (resolvedCourierTrackId && resolvedCourierSvc.includes("pathao")) {
            try {
              const response = await fetch(`/api/pathao-status?id=${encodeURIComponent(resolvedCourierTrackId)}`);
              const data = await response.json();
              const pStatus = data.data?.data?.order?.order_status || data.data?.data?.order?.transfer_status;
              if (data.success && pStatus) {
                 setTrackingResult({ ...order, pathaoStatus: pStatus });
              } else {
                 setTrackingResult({ ...order, pathaoStatus: order.pathaoStatus || order.courierStatus || "Pathao এ খোঁজ পাওয়া যায়নি" });
              }
            } catch (e) {
              setTrackingResult({ ...order, pathaoStatus: order.pathaoStatus || order.courierStatus || "Failed to fetch status" });
            }
          } else {
            setTrackingResult(order);
          }
        } catch (err: any) {
          setTrackingError("সার্ভার বা নেটওয়ার্ক সমস্যা: " + err.message);
        }
        setIsTrackingLoading(false);
      };

    const [isOrderSuccess, setIsOrderSuccess] = useState(false);

    const [completedOrderReceipt, setCompletedOrderReceipt] = useState<any>(null);

    const [isDownloadingReceipt, setIsDownloadingReceipt] = useState(false);

    const [isOrderProcessing, setIsOrderProcessing] = useState(false);
    const isOrderProcessingRef = useRef(false);
    const isInlineOrderProcessingRef = useRef(false);

    const [inlinePhoneFocused, setInlinePhoneFocused] = useState(false);

    const handleVerifyOTP = () => {
        if (adminOTPInput === generatedOTP) {
          if (user) {
            localStorage.setItem(`admin_verified_${user.uid}`, "true");
            sessionStorage.setItem(`admin_verified_${user.uid}`, "true");
          }
          setIsAdminVerified(true);
          setIs2FAPending(false);
          setAdminOTPError("Your admin profile does not have a phone number. Please add one in the admin panel.");
          setAdminOTPInput("");
          setGeneratedOTP("");
        } else {
          setAdminOTPError("Verification code is incorrect.");
        }
      };

    const handleConfirmOrder = async (e: FormEvent) => {
        e.preventDefault();
        if (isOrderProcessing || isOrderProcessingRef.current) return;
        if (isQuotaExceeded) {
          toast.error("Quota exceeded, cannot save data at the moment.");
          return;
        }

        // One spelling for every order: 01XXXXXXXXX (also from +88..., Bengali digits, spaces)
        const customerPhone = toLocalBdMobile(checkoutPhone);
        const address = (checkoutAddress || "").trim();
        const firstName = (checkoutFirstName || checkoutName || "").trim();
        const thana = (checkoutThana || "").trim();
        const email = (checkoutEmail || "").trim();

        if (!firstName) {
          toast.error("Name is required!");
          return;
        }
        if (!address) {
          toast.error("Address is required!");
          return;
        }
        if (!customerPhone) {
          toast.error(BD_PHONE_ERROR);
          return;
        }
        // Same number ordered a little while ago on this device: ask before a second order
        if (!confirmAnotherOrder(customerPhone)) return;

        isOrderProcessingRef.current = true;
        setIsOrderProcessing(true);
        if (!(await confirmCouponStillValid())) {
          isOrderProcessingRef.current = false;
          setIsOrderProcessing(false);
          return;
        }

        const customerName = firstName;
        const checkoutArea = checkoutDistrict
          ? (((checkoutDistrict.includes("ঢাকা") && checkoutDistrict !== "ঢাকা জেলা (বাইরে)")) || checkoutDistrict === "Dhaka") ? "inside" : "outside"
          : (deliveryArea || "inside");
        const addressParts = [address, thana, checkoutDistrict].filter(Boolean);
        const finalAddress = `${addressParts.join(", ")}${checkoutNote ? ` (নোট: ${checkoutNote})` : ""}`;
        const paymentMethod = "cod";
        const orderId = Date.now().toString();
        const normalDeliveryCharge = getDeliveryCharge(checkoutItems, checkoutArea, appliedCoupon);
        const totalWeight = checkoutItems.reduce((acc, item) => acc + (item.product?.weight || 0) * item.quantity, 0);
        const isPreOrder = checkoutItems.some((item) => item.product.isComingSoon);
        const subtotal = checkoutItems.reduce((acc, curr) => acc + getProductPrice(curr.product, curr.quantity) * curr.quantity, 0);
        
        // Product coupon: re-checked against the latest admin settings at the moment of ordering
        const liveCoupon = currentCoupon(couponPool, appliedProductCoupon);
        const couponCut = couponDiscount(checkoutItems, liveCoupon, (it: any) => getProductPrice(it.product, it.quantity));
        // Reward points: 1 point = ৳1, never more than what the products cost after the coupon
        const pointsDiscount = REWARD_POINTS_ENABLED && isApplyingRewardPoints ? Math.max(0, Math.min(availableRewardPoints, subtotal - couponCut)) : 0;
        const deliveryCharge = couponDeliveryCharge(normalDeliveryCharge, liveCoupon, checkoutItems);
        const couponUsed = Boolean(liveCoupon) && (couponCut > 0 || deliveryCharge < normalDeliveryCharge);
        const totalAmount = subtotal + deliveryCharge - pointsDiscount - couponCut;
        const newOrder: any = {
          orderId,
          shortId: String(orderId).slice(-6).toUpperCase(),
          customerName: customerName || (userProfile?.displayName || "Guest"),
          customerPhone: customerPhone || (userProfile?.phone || "N/A"),
          address: finalAddress,
          deliveryArea: checkoutArea,
          deliveryCharge,
          totalWeight,
          pointsUsed: pointsDiscount,
          pointsDiscount: pointsDiscount,
          appliedCoupon,
          ...(couponUsed && liveCoupon ? { discount: couponCut, couponCode: liveCoupon.code, couponPercent: liveCoupon.percent || 0, couponOffer: couponLabel(liveCoupon), couponDeliverySaving: normalDeliveryCharge - deliveryCharge } : {}),
          subtotal,
          isPreOrder,
          ...(freeDeliveryOfferNote(checkoutItems) ? { freeDeliveryOffer: freeDeliveryOfferNote(checkoutItems) } : {}),
          items: checkoutItems.map((item) => {
            const itemColor = (item.color && item.color !== "N/A") ? item.color : undefined;
            const itemSize = (item.size && item.size !== "N/A") ? item.size : undefined;
            const directSmsName = (item.product?.smsName || item.product?.sms_name || '').trim();
            return {
              product: {
                id: item.product.id,
                name: item.product.name,
                smsName: directSmsName,
                price: getProductPrice(item.product, item.quantity),
                buyingPrice: item.product.buyingPrice || 0,
                image: orderImageRef(item.product.id, item.product.image),
                isComingSoon: !!item.product.isComingSoon,
              },
              smsName: directSmsName,
              quantity: item.quantity,
              color: itemColor,
              size: itemSize,
            };
          }),
          total: totalAmount,
          paymentMethod,
          // No online payment on the site yet: COD unless paid from the wallet.
          paymentStatus: (paymentMethod as any) === "cod" ? "cod" : "paid",
          paidAmount: (paymentMethod as any) === "cod" ? 0 : totalAmount,
          codAmount: (paymentMethod as any) === "cod" ? totalAmount : 0,
          transId:
            (paymentMethod as any) !== "cod" && (paymentMethod as any) !== "wallet"
              ? transId || "N/A"
              : (paymentMethod as any) === "wallet"
                ? `WALLET-${orderId}`
                : "N/A",
          date: new Date().toLocaleString("bn-BD"),
          status: "pending",
          createdAt: serverTimestamp(),
          customerEmail: checkoutEmail || user?.email || "",
          district: checkoutDistrict || "",
          thana: thana || "",
          userId: user?.uid || "guest",
          attribution: getStoredAttribution(),
          trackingSignals: getOrderTrackingSignals(),
          purchaseTracked: false,
        };
        try {
          // Stock is taken by the stock ledger in the admin panel (customers cannot write products).
          await persistCustomerOrderSafely({
            // The server checks the prices and saves it; the old direct save only if the server cannot be reached
            writeOrder: async () => {
              const savedId = await placeOrderOnServer(orderId, newOrder, () => user?.getIdToken?.() ?? Promise.resolve(null));
              if (!savedId) await setDoc(doc(db, "orders", orderId), newOrder);
            },
            canClientUpdateStock: false,
          });
          rememberPlacedOrder(customerPhone, orderId);
          setAppliedProductCoupon(null);
          
          // Send confirmation email via PHP endpoint
          try {
            axios.post("/api/confirm-order", newOrder).catch(e => console.error("Email err:", e));
          } catch(e) {}
          try {
            savePhoneProfile(newOrder.customerPhone, customerName, address, checkoutDistrict, thana, checkoutArea);
          } catch(e) {}
          // Local Update
          const localOrder = {
            ...newOrder,
            id: orderId,
            createdAt: new Date().toISOString(),
          };
          const updatedHistory = [localOrder, ...orderHistory];
          setOrderHistory(updatedHistory);
          try {
            localStorage.setItem("ishopbd_orders", JSON.stringify(updatedHistory));
          } catch (e) {
            console.warn("Failed to save orders to localStorage:", e);
          }
          // Notify Admin via sound / realtime
          try {
            notifyAdminsOnNewOrder(orderId, newOrder.total);
          } catch (e) {
            console.warn("Notification failed:", e);
          }
          try {
            const productNames = newOrder.items.map((i: any) => {
              const directSms = (i.smsName || i.product?.smsName || '').trim();
              if (directSms) return directSms;
              const fallback = (i.product?.name || i.name || '').trim();
              return fallback.length > 25 ? fallback.substring(0, 25) + '...' : fallback;
            }).filter(Boolean).join(', ');
            const message = `প্রিয় গ্রাহক, আপনার অর্ডারটি সফল হয়েছে\n${productNames}\nঅর্ডার নাম্বার: #${String(orderId).slice(-6).toUpperCase()}\nমোট বিল: ৳${newOrder.total}\nনতুন পণ্য অর্ডার করতে ভিজিট করুন: www.ishopbd.com ধন্যবাদ!`;
            fetch("/api/send-sms", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ phone: newOrder.customerPhone, message }),
            }).catch(err => console.warn("Auto SMS failed:", err));
          } catch(e) {}
          try {
            const s1 = localStorage.getItem("ishopbd_session_id");
            const s2 = localStorage.getItem("ishopbd_inline_session_id");
            const s3 = localStorage.getItem("ishopbd_landing_session_id");
            if (s1) { deleteDoc(doc(db, "incomplete_orders", s1)).catch(() => {}); localStorage.removeItem("ishopbd_session_id"); }
            if (s2) { deleteDoc(doc(db, "incomplete_orders", s2)).catch(() => {}); localStorage.removeItem("ishopbd_inline_session_id"); }
            if (s3) { deleteDoc(doc(db, "incomplete_orders", s3)).catch(() => {}); localStorage.removeItem("ishopbd_landing_session_id"); }
            axios.post("/api/confirm-order", {
              customerName: newOrder.customerName,
              customerPhone: newOrder.customerPhone,
              address: newOrder.address,
              items: newOrder.items,
              total: newOrder.total,
              sessionId: s1 || s2 || s3,
            }).catch(() => {});
          } catch(e) {}

          // Purchase conversion is intentionally deferred until admin confirms the order.

          setCompletedOrderReceipt({ ...newOrder, orderId });
          window.history.pushState({ orderSuccess: true }, "", "/order-success");
          setIsCheckoutOpen(false);
          setCheckoutItems([]);
          
          // Only clear cart if this was a cart-level checkout
          const isCartCheckout = cartItems.length > 0 && 
                                 checkoutItems.length === cartItems.length && 
                                 checkoutItems.every((item, idx) => 
                                   item.product.id === cartItems[idx].product.id &&
                                   item.quantity === cartItems[idx].quantity &&
                                   item.color === cartItems[idx].color &&
                                   item.size === cartItems[idx].size
                                 );
          if (isCartCheckout) {
            setCartItems([]);
          }
          setTransId("");
          isOrderProcessingRef.current = false;
          setIsOrderProcessing(false);
          setIsApplyingRewardPoints(false);
          setAvailableRewardPoints(0);
        } catch (error: any) {
          console.error("Order error:", error);
          isOrderProcessingRef.current = false;
          setIsOrderProcessing(false);
          if (error instanceof OrderRejectedError) {
            toast.error(error.message, { duration: 8000 });
            return;
          }
          
          try {
            handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
          } catch (fsErr: any) {
            toast.error("অর্ডার প্রসেস করতে সমস্যা হয়েছে: " + (error.message || "Unknown error"));
          }
        }
      };

    const handleInlineOrderSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedProduct) return;
        if (isInlineOrderProcessing || isInlineOrderProcessingRef.current) return;
        if (!validateSelections()) {
          return;
        }
        
        if (!inlineOrderName.trim()) {
          toast.error("দয়া করে আপনার নাম প্রদান করুন।");
          const el = document.getElementById("inline-name-input");
          if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); el.classList.add("border-red-500", "ring-2", "ring-red-500"); setTimeout(() => el.classList.remove("border-red-500", "ring-2", "ring-red-500"), 3000); }
          return;
        }
        const inlinePhone = toLocalBdMobile(inlineOrderPhone);
        if (!inlinePhone) {
          toast.error(BD_PHONE_ERROR);
          const el = document.getElementById("inline-phone-input");
          if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); el.classList.add("border-red-500", "ring-2", "ring-red-500"); setTimeout(() => el.classList.remove("border-red-500", "ring-2", "ring-red-500"), 3000); }
          return;
        }
        if (!inlineOrderAddress.trim()) {
          toast.error("দয়া করে আপনার সম্পূর্ণ ঠিকানা প্রদান করুন।");
          const el = document.getElementById("inline-address-input");
          if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); el.focus(); el.classList.add("border-red-500", "ring-2", "ring-red-500"); setTimeout(() => el.classList.remove("border-red-500", "ring-2", "ring-red-500"), 3000); }
          return;
        }

        if (!confirmAnotherOrder(inlinePhone)) return;

        isInlineOrderProcessingRef.current = true;
        setIsInlineOrderProcessing(true);
        if (!(await confirmCouponStillValid())) {
          isInlineOrderProcessingRef.current = false;
          setIsInlineOrderProcessing(false);
          return;
        }
        try {
          let finalPrice = getProductPrice(selectedProduct, tempSelectedQty);
          if (wholesaleSizeQty && Object.keys(wholesaleSizeQty).length > 0) {
            const totalWholesaleQty = Object.values(wholesaleSizeQty as Record<string, number>).reduce((sum, qty) => sum + qty, 0);
            finalPrice = getProductPrice(selectedProduct, totalWholesaleQty);
          }
          
          let finalAddress = inlineOrderAddress;
          if (inlineOrderDistrict && inlineOrderThana) {
            finalAddress = `${inlineOrderAddress}, ${inlineOrderThana}, ${inlineOrderDistrict}`;
          }
          const inlineLine = [{ product: selectedProduct, quantity: tempSelectedQty }];
          const inlineCoupon = currentCoupon(couponPool, appliedProductCoupon);
          const inlineCouponCut = couponDiscount(inlineLine, inlineCoupon, () => finalPrice);
          // Partner products added for free delivery (still in stock and still a live pair)
          const inlinePartners = inlinePartnerLines.filter((l: any) => l?.product && l.product.id !== selectedProduct.id);
          const inlineAllLines = [{product: selectedProduct, quantity: tempSelectedQty, color: tempSelectedColor, size: tempSelectedSize}, ...inlinePartners];
          const inlinePartnerSubtotal = inlinePartners.reduce((sum: number, l: any) => sum + getProductPrice(l.product, l.quantity || 1) * (l.quantity || 1), 0);
          const inlineNormalDelivery = getDeliveryCharge(inlineAllLines, inlineOrderArea, null);
          const inlineDelivery = couponDeliveryCharge(inlineNormalDelivery, inlineCoupon, inlineLine);
          const inlineCouponUsed = Boolean(inlineCoupon) && (inlineCouponCut > 0 || inlineDelivery < inlineNormalDelivery);
          const orderData = {
            orderId: `ORD${Date.now()}`,
            customerName: inlineOrderName,
            customerPhone: inlinePhone,
            address: finalAddress,
            deliveryArea: inlineOrderArea,
            note: inlineOrderNote,
            items: [{
              product: selectedProduct,
              smsName: (selectedProduct?.smsName || '').trim(),
              quantity: tempSelectedQty,
              color: tempSelectedColor,
              size: tempSelectedSize,
              price: finalPrice,
              wholesaleSizeQty: wholesaleSizeQty
            }, ...inlinePartners.map((l: any) => ({
              product: l.product,
              smsName: (l.product?.smsName || '').trim(),
              quantity: l.quantity || 1,
              color: l.color,
              size: l.size,
              price: getProductPrice(l.product, l.quantity || 1),
            }))],
            subtotal: finalPrice * tempSelectedQty + inlinePartnerSubtotal,
            deliveryCharge: inlineDelivery,
            ...(freeDeliveryOfferNote(inlineAllLines) ? { freeDeliveryOffer: freeDeliveryOfferNote(inlineAllLines) } : {}),
            // The product-page form has no reward points switch, so it never spends points
            pointsDiscount: 0,
            pointsUsed: 0,
            total: (finalPrice * tempSelectedQty) + inlinePartnerSubtotal + inlineDelivery - inlineCouponCut,
            ...(inlineCouponUsed && inlineCoupon ? { discount: inlineCouponCut, couponCode: inlineCoupon.code, couponPercent: inlineCoupon.percent || 0, couponOffer: couponLabel(inlineCoupon), couponDeliverySaving: inlineNormalDelivery - inlineDelivery } : {}),
            status: 'pending',
            createdAt: serverTimestamp(),
            orderType: 'direct_buy',
            customerEmail: user?.email || "",
            district: inlineOrderDistrict,
            userId: user?.uid || "guest",
            attribution: getStoredAttribution(),
            trackingSignals: getOrderTrackingSignals(),
            purchaseTracked: false,
          };

          // Stock is taken by the stock ledger in the admin panel (customers cannot write products).
          await persistCustomerOrderSafely({
            writeOrder: async () => {
              const savedId = await placeOrderOnServer(orderData.orderId, orderData, () => user?.getIdToken?.() ?? Promise.resolve(null));
              if (!savedId) await setDoc(doc(db, "orders", orderData.orderId), orderData);
            },
            canClientUpdateStock: false,
          });
          rememberPlacedOrder(orderData.customerPhone, orderData.orderId);
          setAppliedProductCoupon(null);
          
          // Send confirmation email via PHP endpoint
          try {
            axios.post("/api/confirm-order", orderData).catch(e => console.error("Email err:", e));
          } catch(e) {}
          try {
            savePhoneProfile(orderData.customerPhone, orderData.customerName, inlineOrderAddress, inlineOrderDistrict, inlineOrderThana, orderData.deliveryArea);
          } catch(e) {}
          
          try {
            const productNames = orderData.items.map((i: any) => {
              const directSms = (i.smsName || i.product?.smsName || '').trim();
              if (directSms) return directSms;
              const fallback = (i.product?.name || i.name || '').trim();
              return fallback.length > 25 ? fallback.substring(0, 25) + '...' : fallback;
            }).filter(Boolean).join(', ');
            const message = `প্রিয় গ্রাহক, আপনার অর্ডারটি সফল হয়েছে\n${productNames}\nঅর্ডার নাম্বার: #${String(orderData.orderId).slice(-6).toUpperCase()}\nমোট বিল: ৳${orderData.total}\nনতুন পণ্য অর্ডার করতে ভিজিট করুন: www.ishopbd.com ধন্যবাদ!`;
            fetch("/api/send-sms", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ phone: orderData.customerPhone, message }),
            }).catch(err => console.warn("Auto SMS failed:", err));
          } catch(e) {}
          try {
            const s1 = localStorage.getItem("ishopbd_session_id");
            const s2 = localStorage.getItem("ishopbd_inline_session_id");
            const s3 = localStorage.getItem("ishopbd_landing_session_id");
            if (s1) { deleteDoc(doc(db, "incomplete_orders", s1)).catch(() => {}); localStorage.removeItem("ishopbd_session_id"); }
            if (s2) { deleteDoc(doc(db, "incomplete_orders", s2)).catch(() => {}); localStorage.removeItem("ishopbd_inline_session_id"); }
            if (s3) { deleteDoc(doc(db, "incomplete_orders", s3)).catch(() => {}); localStorage.removeItem("ishopbd_landing_session_id"); }
          } catch(e) {}

          // Track Purchase (Browser + Server-Side CAPI/Events API with Event ID Deduplication)
          try {
            const inlineItems = orderData.items.map((i: any) => ({
              id: i.product.id,
              name: i.product.name,
              price: i.price || i.product.price,
              quantity: i.quantity,
              category: i.product.category,
              brand: i.product.brand,
            }));
            if (lastInlineCheckoutProductRef.current !== orderData.items[0]?.product?.id) {
              lastInlineCheckoutProductRef.current = orderData.items[0]?.product?.id || null;
              trackInitiateCheckout(inlineItems, orderData.subtotal || orderData.total);
            }

          } catch (err) {}
          // Show receipt
          setCompletedOrderReceipt(orderData);
          window.history.pushState({ orderSuccess: true }, "", "/order-success");
          
          // Reset form
          setInlineOrderName("");
          setInlineOrderPhone("");
          setInlineOrderAddress("");
          setInlineOrderNote("");
          setInlinePartnerLines([]);
          
          setIsProductDetailsOpen(false);
        } catch (error) {
          console.error('Error placing order:', error);
          if (error instanceof OrderRejectedError) {
            toast.error(error.message, { duration: 8000 });
            return;
          }
          const msg = error instanceof Error ? error.message : "অজানা ত্রুটি";
          alert('অর্ডার প্লেস করতে সমস্যা হয়েছে: ' + msg + '\n(সার্ভার লিমিট শেষ হয়ে থাকলে কিছুক্ষণ পর চেষ্টা করুন)');
        } finally {
          isInlineOrderProcessingRef.current = false;
          setIsInlineOrderProcessing(false);
        }
      };
    
  const { user, setUser, userProfile, setUserProfile, expenses, setExpenses, likedProducts, setLikedProducts, likedProductsRef, likeInProgressRef } = useAuthContext();
  const isInitialOrderLoadRef = useRef(true);
  
  const playNotificationSound = useCallback(() => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime);
      oscillator.frequency.exponentialRampToValueAtTime(1760, audioCtx.currentTime + 0.1);
      gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.05);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      oscillator.start();
      oscillator.stop(audioCtx.currentTime + 0.2);
    } catch (e) {
      console.log('Audio error:', e);
    }
  }, []);
  // Incomplete order alert: two soft low notes, so it sounds different from a new order
  const playIncompleteAlert = useCallback(() => {
    try {
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      [523, 659].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t = ctx.currentTime + i * 0.18;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(0.25, t + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.26);
      });
    } catch (e) {
      console.log("Audio error:", e);
    }
  }, []);
  // Global Quota Listener
  useEffect(() => {
    const handleQuotaExceeded = () => {
      if (!isQuotaExceeded) {
        setIsQuotaExceeded(true);
        console.warn("Global Quota exceeded detected.");
        toast.error("সার্ভার রিড/রাইট লিমিট শেষ! দয়া করে কিছুক্ষণ পর চেষ্টা করুন।", {
          duration: 5000,
          id: "quota-error"
        });
      }
    };
    window.addEventListener("firestore-quota-exceeded", handleQuotaExceeded);
    return () => window.removeEventListener("firestore-quota-exceeded", handleQuotaExceeded);
  }, []);
  const [selectedOrderForRefund, setSelectedOrderForRefund] = useState<any>(null);
  const [selectedOrderForDetails, setSelectedOrderForDetails] = useState<any>(null);
    const [quickEditOrderId, setQuickEditOrderId] = useState<string | null>(null);
    const [quickEditData, setQuickEditData] = useState<{customerName: string; customerPhone: string; address: string}>({customerName: "", customerPhone: "", address: ""});
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [isEditingOrder, setIsEditingOrder] = useState(false);
  const [editingOrderData, setEditingOrderData] = useState<any>({});
  
  const [adminStartDate, setAdminStartDate] = useState<string>("");
  const [adminEndDate, setAdminEndDate] = useState<string>("");
  const [adminOrderAreaFilter, setAdminOrderAreaFilter] = useState<string>("all");
  const [reportTimeframe, setReportTimeframe] = useState<string>("28d");
  
    const handleQuickEditOrderItems = (order: any) => {
      const rawItems = JSON.parse(JSON.stringify(Array.isArray(order?.items) ? order.items : []));
      const normalizedItems = rawItems.map((it: any) => {
        const qty = Math.max(1, Number(it?.quantity) || 1);
        const rawPrice = Number(it?.price);
        const uPrice = Number.isFinite(rawPrice) && rawPrice > 0
          ? rawPrice
          : (Number(getProductPrice(it?.product, qty)) || 0);
        return {
          ...it,
          name: it?.name || it?.product?.name || 'Product',
          quantity: qty,
          price: uPrice,
          color: it?.color && it.color !== 'N/A' ? it.color : '',
          size: it?.size && it.size !== 'N/A' ? it.size : '',
        };
      });
      const fallbackSubtotal = normalizedItems.reduce(
        (acc: number, curr: any) => acc + (Number(curr.price) || 0) * (Number(curr.quantity) || 1),
        0,
      );
      const initialSubtotal = order?.subtotal !== undefined && order?.subtotal !== null
        ? Number(order.subtotal)
        : (fallbackSubtotal > 0
            ? fallbackSubtotal
            : Math.max(0, (Number(order?.total) || 0) - (Number(order?.deliveryCharge) || 0) + (Number(order?.discount) || 0)));
      const inferredArea: 'inside' | 'outside' =
        order?.deliveryArea === 'inside' || order?.deliveryArea === 'outside'
          ? order.deliveryArea
          : (String(order?.district || '').includes('ঢাকা') && !String(order?.district || '').includes('বাইরে')) ||
            String(order?.address || '').toLowerCase().includes('dhaka')
          ? 'inside'
          : 'outside';

      setSelectedOrderForDetails(order);
      setEditingOrderData({
        customerName: order.customerName || "",
        customerPhone: order.customerPhone || "",
        address: order.address || "",
        district: cleanLegacyDistrict(order.district),
        deliveryArea: inferredArea,
        items: normalizedItems,
        subtotal: initialSubtotal,
        discount: Number(order.discount || 0),
        deliveryCharge: Number(order.deliveryCharge || 0),
        totalWeight: order.totalWeight !== undefined && order.totalWeight !== null ? Number(order.totalWeight) : 0.5,
        status: order.status || "pending",
      });
      setIsEditingOrder(true);
    };
    const handleUpdateOrderDetails = async () => {
    if (!selectedOrderForDetails || !editingOrderData.customerName || !editingOrderData.customerPhone || !editingOrderData.address) {
      toast.error("কাস্টমারের নাম, ফোন ও ঠিকানা আবশ্যক");
      return;
    }
    if (Array.isArray(editingOrderData.items) && editingOrderData.items.length === 0) {
      toast.error("অর্ডারে কমপক্ষে ১টি প্রোডাক্ট যোগ করুন");
      return;
    }
    try {
      const updatedItems = (editingOrderData.items || selectedOrderForDetails.items || []).map((it: any) => {
        const qty = Math.max(1, Number(it?.quantity) || 1);
        const uPrice = Number(it?.price) >= 0 ? Number(it.price) : (Number(getProductPrice(it?.product, qty)) || 0);
        return {
          ...it,
          name: it?.name || it?.product?.name || 'Product',
          quantity: qty,
          price: uPrice,
          color: it?.color ? String(it.color).trim() : 'N/A',
          size: it?.size ? String(it.size).trim() : 'N/A',
        };
      });

      const computedFromItems = updatedItems.reduce((acc: number, curr: any) => {
        return acc + ((Number(curr?.price) || 0) * (Number(curr?.quantity) || 1));
      }, 0);

      const subtotal = editingOrderData.subtotal !== undefined && editingOrderData.subtotal !== null
        ? Math.max(0, Number(editingOrderData.subtotal) || 0)
        : computedFromItems;

      const deliveryCharge = Math.max(0, Number(editingOrderData.deliveryCharge !== undefined ? editingOrderData.deliveryCharge : (selectedOrderForDetails.deliveryCharge || 0)) || 0);
      const discount = Math.max(0, Number(editingOrderData.discount !== undefined ? editingOrderData.discount : (selectedOrderForDetails.discount || 0)) || 0);
      const totalWeight = Math.max(0, Number(editingOrderData.totalWeight !== undefined ? editingOrderData.totalWeight : (selectedOrderForDetails.totalWeight || 0.5)) || 0);
      const total = Math.max(0, subtotal - discount + deliveryCharge);
      // Keep what was already paid; the courier collects the new remainder.
      const payNow = getPaymentInfo(selectedOrderForDetails);
      const payFields = paymentFields({ total }, payNow.state === "cod"
        ? { state: "cod" }
        : { state: payNow.state === "due" ? "due" : "partial", via: payNow.via, paidAmount: payNow.paid });
      const codAmount = payFields.codAmount;

      const patch: Record<string, any> = {
        customerName: String(editingOrderData.customerName).trim(),
        customerPhone: String(editingOrderData.customerPhone).trim(),
        address: String(editingOrderData.address).trim(),
        district: String(editingOrderData.district ?? selectedOrderForDetails.district ?? "").trim(),
        deliveryArea: editingOrderData.deliveryArea || selectedOrderForDetails.deliveryArea || "outside",
        items: updatedItems,
        subtotal,
        discount,
        deliveryCharge,
        totalWeight,
        total,
        ...payFields,
        codAmount
      };

      await updateDoc(doc(db, "orders", selectedOrderForDetails.id), patch);

      // One Save also applies the status chosen in the same window (stock, SMS and tracking
      // run through the normal status path, after the edited items are stored).
      const nextStatus = String(editingOrderData.status || selectedOrderForDetails.status || "pending");
      const statusChanged = nextStatus !== (selectedOrderForDetails.status || "pending");
      if (statusChanged) {
        await handleUpdateOrderStatus(selectedOrderForDetails.id, nextStatus);
      }

      const newOrderData = {
        ...selectedOrderForDetails,
        ...patch,
        status: nextStatus,
      };
      setOrderHistory(prev => prev.map(o => o.id === selectedOrderForDetails.id ? { ...o, ...patch, status: nextStatus } : o));
      setIsEditingOrder(false);
      if (statusChanged) {
        setSelectedOrderForDetails(null);
        toast.success(`অর্ডার সেভ হয়েছে · ${nextStatus.charAt(0).toUpperCase()}${nextStatus.slice(1)}`);
      } else {
        setSelectedOrderForDetails(newOrderData);
        toast.success("অর্ডার সফলভাবে আপডেট হয়েছে!");
      }
    } catch (e) {
      console.error("Failed to update order details", e);
      alert("অর্ডার আপডেট করতে সমস্যা হয়েছে।");
    }
  };
  const [refundReason, setRefundReason] = useState("");
  const [isSubmittingRefund, setIsSubmittingRefund] = useState(false);
  const [refundRequests, setRefundRequests] = useState<any[]>([]);
  // Inline Order State
  const [isInlineDistrictOpen, setIsInlineDistrictOpen] = useState(false);
  const [isInlineThanaOpen, setIsInlineThanaOpen] = useState(false);
  const [inlineThanaSearch, setInlineThanaSearch] = useState("");
  const [isInlineThanaOpenWholesale, setIsInlineThanaOpenWholesale] = useState(false);
  const [inlineThanaSearchWholesale, setInlineThanaSearchWholesale] = useState("");
  const [inlineDistrictSearch, setInlineDistrictSearch] = useState("");
  const [isInlineDistrictOpenWholesale, setIsInlineDistrictOpenWholesale] = useState(false);
  const [inlineDistrictSearchWholesale, setInlineDistrictSearchWholesale] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [appliedProductCoupon, setAppliedProductCoupon] = useState<Coupon | null>(null);
  // The coupon list is private to the admin: the shop only knows the coupon the customer applied
  const couponPool = useMemo<Coupon[]>(() => (appliedProductCoupon ? [appliedProductCoupon] : []), [appliedProductCoupon]);
  // Right before an order is saved: the admin may have stopped or changed the coupon since it was applied
  const confirmCouponStillValid = async (): Promise<boolean> => {
    if (!appliedProductCoupon) return true;
    const fresh = currentCoupon(await lookupCoupon(appliedProductCoupon.code, couponPool), appliedProductCoupon);
    if (!fresh) {
      setAppliedProductCoupon(null);
      toast.error("কুপনটি এখন আর চালু নেই, তাই ছাড় বাদ দেওয়া হয়েছে। নতুন মোট দেখে আবার অর্ডার করুন।");
      return false;
    }
    if (JSON.stringify(fresh) !== JSON.stringify(appliedProductCoupon)) {
      setAppliedProductCoupon(fresh);
      toast("কুপনের ছাড় বদলেছে। নতুন মোট দেখে আবার অর্ডার করুন।");
      return false;
    }
    return true;
  };
  const [transactions, setTransactions] = useState<any[]>([]);
  
  
  const [transId, setTransId] = useState("");
  const [isPaymentSimulating, setIsPaymentSimulating] = useState(false);
  const [chatMessage, setChatMessage] = useState("");
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [isAdminRecording, setIsAdminRecording] = useState(false);
  const [adminMediaRecorder, setAdminMediaRecorder] = useState<MediaRecorder | null>(null);
  const [sessionId] = useState(() => {
    const saved = localStorage.getItem("ishopbd_chat_session");
    if (saved && saved.startsWith("guest_")) return saved;
    const newId = "guest_" + Math.random().toString(36).substring(2, 9);
    localStorage.setItem("ishopbd_chat_session", newId);
    return newId;
  });
  const [supportChats, setSupportChats] = useState<any[]>([]);
  const [selectedChat, setSelectedChat] = useState<any>(null);
  const [replyMessage, setReplyMessage] = useState("");
  const [adminOrdersLimit, setAdminOrdersLimit] = useState(100);
  const [mediaRecorder, setMediaRecorder] = useState<MediaRecorder | null>(
    null,
  );
  const [currentBanner, setCurrentBanner] = useState(0);
  const [bannerDirection, setBannerDirection] = useState(1);
  const [isBannerHovered, setIsBannerHovered] = useState(false);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const lastTrackedSearchRef = useRef<string>("");
  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchInput);
      const q = searchInput.trim();
      if (q.length >= 2 && q !== lastTrackedSearchRef.current) {
        lastTrackedSearchRef.current = q;
        trackSearch(q);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const [isMobileSearchExpanded, setIsMobileSearchExpanded] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const productsPerPage = 20; // divisible by 2, 4 and 5 columns: no lone card on the last row
  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery, activeCampaign, isTrendingFilterActive]);
  // Policy pages have their own addresses (/about, /privacy-policy, /refund-policy, /terms):
  // opening one shows it in the address bar, and such an address opens it.
  useEffect(() => {
    const fromUrl = policyFromPath(window.location.pathname);
    if (fromUrl) setActivePolicy(fromUrl);
    const onPop = () => setActivePolicy(policyFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const prevPolicyRef = useRef<string | null>(null);
  useEffect(() => {
    const onPath = policyFromPath(window.location.pathname);
    if (activePolicy && onPath !== activePolicy) window.history.pushState({ policy: activePolicy }, "", policyPath(activePolicy as any));
    // Closed by the person (not on first load, when the policy is still being opened)
    else if (!activePolicy && prevPolicyRef.current && onPath) window.history.pushState({}, "", "/");
    prevPolicyRef.current = activePolicy;
  }, [activePolicy]);

  // Choosing a category or searching leaves the campaign.
  useEffect(() => {
    if (!activeCampaign) return;
    if ((selectedCategory && selectedCategory !== "all" && selectedCategory !== "All") || searchQuery) {
      setActiveCampaign(null);
    }
  }, [selectedCategory, searchQuery]);
  // Use effects for URL handling
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const categoryParam = params.get("category");
    const subcategoryParam = params.get("subcategory") || params.get("sub");
    let campaignSlug = params.get("campaign");
    if (!campaignSlug && window.location.pathname.startsWith("/campaign/")) {
      const parts = window.location.pathname.replace(/^\/campaign\//, "").split("/");
      campaignSlug = parts[0] || "";
    }
    if (campaignSlug && campaigns.length > 0) {
      const found = campaigns.find((c) => (c.slug === campaignSlug || c.id === campaignSlug) && c.isActive);
      if (found) {
        setActiveCampaign(found);
        setSelectedCategory("all");
        setSelectedSubcategory("all");
        setSearchInput("");
      } else if (!activeCampaign) {
        toast("এই অফারটি এখন চালু নেই। আমাদের অন্য পণ্যগুলো দেখুন।", { icon: "ℹ️" });
        window.history.replaceState({}, "", "/");
      }
    }
    if (categoryParam) {
      setSelectedCategory(categoryParam);
      if (subcategoryParam) {
        setSelectedSubcategory(subcategoryParam);
      }
      setTimeout(() => {
        const productsSection = document.getElementById("product-display-section");
        if (productsSection) {
          productsSection.scrollIntoView({ behavior: "smooth" });
        }
      }, 500);
    }
  }, [campaigns]);
  const copyCategoryLink = (categoryName: string, subcategoryName?: string) => {
    const path = getCategoryPath(categoryName, subcategoryName);
    const shareUrl = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      const label = subcategoryName && subcategoryName !== 'all' ? `${categoryName} > ${subcategoryName}` : categoryName;
      toast.success(`"${label}" লিঙ্ক কপি হয়েছে!`);
    }).catch(err => {
      console.error("Copy failed", err);
      toast.error("লিঙ্ক কপি করা সম্ভব হয়নি।");
    });
  };
  const copyLandingPageLink = (productId: string) => {
    const prod = products.find(p => p.id === productId);
    const path = prod ? getProductPath(prod) : `/product/${productId}`;
    const shareUrl = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      toast.success("Product link copied to clipboard!");
    }).catch(err => {
      console.error("Copy failed", err);
      toast.error("Failed to copy product link.");
    });
  };
  const openLandingEditor = (product: any) => {
    setLandingEditorProduct(product);
    const cfg = product.landingConfig;
    setLandingEditorConfig({
      headline: cfg?.headline || "",
      subheadline: cfg?.subheadline || "",
      badgeText: cfg?.badgeText || "",
      extraImages: cfg?.extraImages || [],
      features: cfg?.features || [
        { icon: "zap", title: "প্রিমিয়াম কোয়ালিটি", desc: "আমরা সরাসরি কারখানা থেকে সেরা মানের পণ্য সরবরাহ করি।" },
        { icon: "thumbsup", title: "সহজ ব্যবহার উপযোগিতা", desc: "যেকোনো বয়সের মানুষের জন্য সহজ ডিজাইন।" },
        { icon: "truck", title: "দ্রুত ডেলিভারি সুবিধা", desc: "অর্ডার করার ২৪-৭২ ঘণ্টাএ° মধ্যে হোম ডেলিভারি।" },
        { icon: "shield", title: "নিশ্চিন্তে ক্যাশ অন ডেলিভারি", desc: "প্রোডাক্ট পেয়ে সন্তুষ্ট হয়ে তারপর মূল্য পরিশোধ।" },
      ],
      bodyText: cfg?.bodyText || "",
      videoUrls: cfg?.videoUrls || [],
      packages: cfg?.packages || [],
      priceOverride: cfg?.priceOverride || "",
      oldPriceOverride: cfg?.oldPriceOverride || "",
      showTrustBadges: cfg?.showTrustBadges !== false,
    });
  };
  const saveLandingConfig = async () => {
    if (!landingEditorProduct?.id) return;
    setIsSavingLandingConfig(true);
    try {
      const configToSave = { ...landingEditorConfig };
      await updateDoc(doc(db, "products", landingEditorProduct.id), { landingConfig: configToSave, updatedAt: serverTimestamp() });
      setProducts(prev => prev.map(p => p.id === landingEditorProduct.id ? { ...p, landingConfig: configToSave } as any : p));
      toast.success("ল্যান্ডিং পেজ কনফিগ সেভ হয়েছে!");
    } catch (err: any) {
      toast.error("সেভ করতে সমস্যা হয়েছে!");
    } finally {
      setIsSavingLandingConfig(false);
    }
  };
  const handleLandingEditorImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const currentCount = landingEditorConfig.extraImages?.length || 0;
    if (currentCount + files.length > 3) { toast.error("সর্বোচ্চ ৩টা ছবি যোগ করা যাবে!"); return; }
    for (const file of files) {
      try {
        const compressed = await import('browser-image-compression').then(m => (m.default as any)(file as any, { maxSizeMB: 0.2, maxWidthOrHeight: 1200, useWebWorker: true })) as File;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const dataUrl = ev.target?.result as string;
          setLandingEditorConfig((prev: any) => ({ ...prev, extraImages: [...(prev.extraImages || []), dataUrl] }));
        };
        reader.readAsDataURL(compressed);
      } catch { toast.error("ছবি লোড করতে সমস্যা!"); }
    }
    e.target.value = "";
  };
  
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [orderHistory, setOrderHistory] = useState<any[]>([]);
  const [isOrdersLoading, setIsOrdersLoading] = useState(true);
  const [isExportDropdownOpen, setIsExportDropdownOpen] = useState(false);
  const exportDropdownRef = useRef<HTMLDivElement>(null);
  const [activeProductDropdown, setActiveProductDropdown] = useState<string | null>(null);
  const productDropdownRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const handleClickOutside = (event: any) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(event.target as Node)) {
        setIsExportDropdownOpen(false);
      }
      if (productDropdownRef.current && !productDropdownRef.current.contains(event.target as Node)) {
        setActiveProductDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);
  const [incompleteOrders, setIncompleteOrders] = useState<any[]>([]);
  const [orderSearchQuery, setOrderSearchQuery] = useState("");
  const [selectedOrderStatusFilter, setSelectedOrderStatusFilter] = useState("all");
  const [showOnlyPreOrders, setShowOnlyPreOrders] = useState(false);
  // Reset pagination when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, searchQuery, selectedBrand, selectedColor, activeCampaign, showOnlyPreOrders, isTrendingFilterActive, minPrice, maxPrice, sortBy]);
  // Persist cart
  const [isChatOpen, setIsChatOpen] = useState(false);
  // Landing Page States
  const [landingName, setLandingName] = useState("");
  const [landingPhone, setLandingPhone] = useState("");
  const [landingAddress, setLandingAddress] = useState("");
  const [landingPackageIndex, setLandingPackageIndex] = useState(0);
  // Free-delivery partner products added in the landing page order form (one each)
  const [landingPartnerLines, setLandingPartnerLines] = useState<any[]>([]);
  const [landingDistrict, setLandingDistrict] = useState("");
  const [landingThana, setLandingThana] = useState("");
  const [isLandingDistrictOpen, setIsLandingDistrictOpen] = useState(false);
  const [isLandingThanaOpen, setIsLandingThanaOpen] = useState(false);
  const [landingDistrictSearch, setLandingDistrictSearch] = useState("");
  const [landingThanaSearch, setLandingThanaSearch] = useState("");
  const [landingArea, setLandingArea] = useState("inside"); // inside / outside
  const [isLandingSubmitting, setIsLandingSubmitting] = useState(false);
  const [landingPhoneFocused, setLandingPhoneFocused] = useState(false);
  const landingProductId = urlParams.get("landing");
  const landingProduct = useMemo(() => {
    if (!landingProductId || products.length === 0) return null;
    return products.find(p => p.id === landingProductId && !p.deleted) || null;
  }, [landingProductId, products]);
  // A different product page / landing page starts without partner products
  useEffect(() => { setInlinePartnerLines([]); }, [selectedProduct?.id]);
  useEffect(() => { setLandingPartnerLines([]); }, [landingProduct?.id]);
  
  const liveSearchResults = useMemo(() => {
    if (!searchInput.trim() || products.length === 0) return [];
    const q = searchInput.trim().toLowerCase();
    return products
      .filter((p) => {
        if (p.deleted || p.isPublished === false) return false;
        const name = (p.name || "").toLowerCase();
        const code = (p.code || "").toLowerCase();
        const category = (p.category || "").toLowerCase();
        const brand = (p.brand || "").toLowerCase();
        const tags = (p.tags || "").toLowerCase();
        return name.includes(q) || code.includes(q) || category.includes(q) || brand.includes(q) || tags.includes(q);
      })
      .slice(0, 8);
  }, [searchInput, products]);
  
  // Reward Points State
  const [checkingRewardPoints, setCheckingRewardPoints] = useState(false);
  const calculateRewardPoints = async (phone: string) => {
    // Reward points are switched off for now (owner's decision): no points are shown or spent.
    // To switch them back on, set REWARD_POINTS_ENABLED to true.
    if (!REWARD_POINTS_ENABLED) {
      setAvailableRewardPoints(0);
      setIsApplyingRewardPoints(false);
      return;
    }
    if (!phone || phone.trim().length < 11) {
      setAvailableRewardPoints(0);
      return;
    }
    setCheckingRewardPoints(true);
    try {
      // Counted on the server: a customer's browser may not list orders by phone number.
      // 1 point per ৳100 of delivered orders, 1 point = ৳1 off.
      const res = await fetch("/api/reward-points", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: phone.trim() }),
      });
      const data = res.ok ? await res.json().catch(() => null) : null;
      const pointsAvailable = Math.floor(Number(data?.points) || 0);
      setAvailableRewardPoints(pointsAvailable > 0 ? pointsAvailable : 0);
    } catch (e) {
      console.error("Error fetching reward points", e);
    } finally {
      setCheckingRewardPoints(false);
    }
  };

  const lastTrackedViewRef = useRef<string | null>(null);
  const wasCheckoutOpenRef = useRef<boolean>(false);
  const lastInlineCheckoutProductRef = useRef<string | null>(null);

  useEffect(() => {
    void initTracking();
    void trackPlatformVisit();
  }, []);

  useEffect(() => {
    const activeProd = isProductDetailsOpen && selectedProduct ? selectedProduct : landingProduct;
    if (!activeProd || !activeProd.id) {
      if (!isProductDetailsOpen && !landingProduct) {
        lastTrackedViewRef.current = null;
      }
      return;
    }
    const viewKey = `${landingProduct && !isProductDetailsOpen ? "landing" : "modal"}:${activeProd.id}`;
    if (lastTrackedViewRef.current === viewKey) return;
    lastTrackedViewRef.current = viewKey;
    trackViewContent({
      id: activeProd.id,
      name: activeProd.name,
      price: Number(activeProd.price || 0),
      category: activeProd.category,
      brand: activeProd.brand,
    });
    trackProductView(activeProd.id);
  }, [isProductDetailsOpen, selectedProduct?.id, landingProduct?.id]);

  useEffect(() => {
    if (isCheckoutOpen && checkoutItems.length > 0 && !wasCheckoutOpenRef.current) {
      wasCheckoutOpenRef.current = true;
      const items = checkoutItems.map((i: any) => ({
        id: i.product.id,
        name: i.product.name,
        price: getProductPrice(i.product, i.quantity),
        quantity: i.quantity,
        category: i.product.category,
        brand: i.product.brand,
      }));
      const totalVal = items.reduce((sum: number, item: any) => sum + item.price * item.quantity, 0);
      trackInitiateCheckout(items, totalVal);
    } else if (!isCheckoutOpen) {
      wasCheckoutOpenRef.current = false;
    }
  }, [isCheckoutOpen, checkoutItems]);

  useEffect(() => {
    if (!isProductDetailsOpen || !selectedProduct?.id) {
      lastInlineCheckoutProductRef.current = null;
      return;
    }
    if (inlinePhoneFocused && lastInlineCheckoutProductRef.current !== selectedProduct.id) {
      lastInlineCheckoutProductRef.current = selectedProduct.id;
      const qty = Math.max(1, Number(tempSelectedQty || 1));
      const unitPrice = getProductPrice(selectedProduct, qty);
      trackInitiateCheckout(
        [{
          id: selectedProduct.id,
          name: selectedProduct.name,
          price: unitPrice,
          quantity: qty,
          category: selectedProduct.category,
          brand: selectedProduct.brand,
        }],
        unitPrice * qty
      );
    }
  }, [inlinePhoneFocused, isProductDetailsOpen, selectedProduct?.id]);

  const [savedProfiles, setSavedProfiles] = useState<any[]>(() => {
    try {
      const saved = localStorage.getItem("ishopbd_saved_profiles");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      calculateRewardPoints(checkoutPhone);
    }, 1000);
    return () => clearTimeout(delayDebounceFn);
  }, [checkoutPhone]);
  
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      calculateRewardPoints(inlineOrderPhone);
    }, 1000);
    return () => clearTimeout(delayDebounceFn);
  }, [inlineOrderPhone]);
  useEffect(() => {
    const activeTrackedItems = checkoutItems.length > 0 ? checkoutItems : cartItems;
    const syncCartIncompleteOrder = () => {
      let sessionId = localStorage.getItem("ishopbd_session_id");
      if (!sessionId) {
        sessionId = "cart_" + Date.now().toString() + "_" + Math.random().toString(36).substring(2, 9);
        localStorage.setItem("ishopbd_session_id", sessionId);
      }
      if (activeTrackedItems.length > 0) {
        const totalAmt = activeTrackedItems.reduce((sum: number, item: any) => sum + (getProductPrice(item.product, item.quantity) * item.quantity), 0);

        // Auto-resolve best available phone number
        const resolvedPhone = (
          checkoutPhone?.trim() ||
          userProfile?.phone?.trim() ||
          user?.phoneNumber?.trim() ||
          (savedProfiles?.[0]?.phone ? savedProfiles[0].phone.trim() : "") ||
          ""
        ).trim();

        // Auto-resolve best available customer name
        const resolvedName = (
          checkoutName?.trim() ||
          userProfile?.displayName?.trim() ||
          userProfile?.name?.trim() ||
          user?.displayName?.trim() ||
          (savedProfiles?.[0]?.name ? savedProfiles[0].name.trim() : "") ||
          (user?.email ? user.email.split("@")[0] : "") ||
          ""
        ).trim();

        // Auto-resolve best available address
        const resolvedAddress = (
          checkoutAddress?.trim() ||
          userProfile?.address?.trim() ||
          (savedProfiles?.[0]?.address ? savedProfiles[0].address.trim() : "") ||
          ""
        ).trim();

        const resolvedDistrict = checkoutDistrict || userProfile?.district || savedProfiles?.[0]?.district || "";
        const resolvedThana = checkoutThana || userProfile?.thana || savedProfiles?.[0]?.thana || "";
        const cleanDigits = normalizeBdPhone(resolvedPhone);
        const hasPhone = cleanDigits.length >= 6;

        if (hasPhone) {
          setDoc(doc(db, "incomplete_orders", sessionId), {
            phone: cleanDigits,
            name: resolvedName || "অজ্ঞাত ক্রেতা",
            address: resolvedAddress,
            district: resolvedDistrict,
            thana: resolvedThana,
            items: activeTrackedItems.map((item: any) => ({
              id: item.product.id,
              name: item.product.name,
              price: getProductPrice(item.product, item.quantity),
              quantity: item.quantity,
              color: item.color || null,
              size: item.size || null,
              image: item.product.image || item.product.images?.[0] || ""
            })),
            totalAmount: totalAmt,
            updatedAt: serverTimestamp(),
            date: new Date().toLocaleString("bn-BD"),
            type: checkoutItems.length > 0 && cartItems.length === 0 ? "buy_now_checkout" : "cart_checkout",
            attribution: getStoredAttribution(),
            sessionId: sessionId,
            smsSent: false
          }, { merge: true }).catch(console.error);
        }
      }
    };

    const timeoutId = setTimeout(syncCartIncompleteOrder, 200);
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        syncCartIncompleteOrder();
      }
    };
    window.addEventListener('pagehide', syncCartIncompleteOrder);
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('pagehide', syncCartIncompleteOrder);
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
    };
  }, [cartItems, checkoutItems, checkoutPhone, checkoutName, checkoutAddress, checkoutDistrict, checkoutThana, userProfile, user, savedProfiles]);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const handleDownloadReceipt = async () => {
    if (!receiptRef.current) return;
    try {
      setIsDownloadingReceipt(true);
      const { toPng } = await import('html-to-image');
      const node = receiptRef.current;
      const dataUrl = await toPng(node, {
        quality: 1.0,
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        height: node.scrollHeight,
        width: node.scrollWidth,
        style: { transform: 'none' }
      });
      const link = document.createElement("a");
      link.href = dataUrl;
      link.download = `Receipt_${completedOrderReceipt?.orderId || "Order"}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setCompletedOrderReceipt(null);
    } catch (err: any) {
      console.error("Error downloading receipt:", err);
      toast.error("ডাউনলোড ফেইল হয়েছে: " + err.message);
    } finally {
      setIsDownloadingReceipt(false);
    }
  };
  const [isMultiOrderSelectionOpen, setIsMultiOrderSelectionOpen] =
    useState(false);
  const sortBannersByOrder = (list: any[]) =>
    [...list].sort((a, b) => Number(a?.order ?? 0) - Number(b?.order ?? 0));

  const [activeBanners, setActiveBanners] = useState<any[]>(() => {
    try {
      if (typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_BANNERS__) && (window as any).__INITIAL_BANNERS__.length > 0) {
        return sortBannersByOrder((window as any).__INITIAL_BANNERS__);
      }
      const cached = localStorage.getItem(STORAGE_KEYS.BANNERS);
      const parsed = cached ? JSON.parse(cached) : [];
      return Array.isArray(parsed) && parsed.length > 0 ? sortBannersByOrder(parsed) : [];
    } catch {
      return [];
    }
  });
  const [isBannersResolved, setIsBannersResolved] = useState<boolean>(() => {
    try {
      if (typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_BANNERS__) && (window as any).__INITIAL_BANNERS__.length > 0) {
        return true;
      }
      const cached = localStorage.getItem(STORAGE_KEYS.BANNERS);
      const parsed = cached ? JSON.parse(cached) : [];
      return Array.isArray(parsed) && parsed.length > 0;
    } catch {
      return false;
    }
  });
  const heroBanners = useMemo(() => {
    return sortBannersByOrder(activeBanners.filter(b => (b.type || 'hero') === 'hero'));
  }, [activeBanners]);
  const secondaryBanners = useMemo(() => sortBannersByOrder(activeBanners.filter(b => b.type === 'secondary')), [activeBanners]);
  const productsByCategory = useMemo(() => {
    const map: Record<string, any[]> = {};
    for (const p of products) {
      if (p.category && !p.deleted && p.isPublished !== false) {
        if (!map[p.category]) map[p.category] = [];
        map[p.category].push(p);
      }
    }
    return map;
  }, [products]);
  const [adminList, setAdminList] = useState<AdminUser[]>(() => {
    try {
      const cached = localStorage.getItem(STORAGE_KEYS.ADMINS);
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminPhone, setNewAdminPhone] = useState("");
  const [isCourierModalOpen, setIsCourierModalOpen] = useState(false);
  const [courierSelection, setCourierSelection] = useState({
    order: null as any,
    service: "Steadfast",
    trackingId: "",
    codAmount: 0,
  });
  const [siteConfig, setSiteConfig] = useState<{
    couponCode: string;
    isCouponPublic: boolean;
    whatsappNumber: string;
    bkashNumber: string;
    nagadNumber: string;
    rocketNumber: string;
    bankDetails: string;
    aboutUs: string;
    privacyPolicy: string;
    refundPolicy: string;
    termsAndConditions: string;
    supportPhone1: string;
    supportPhone2: string;
    facebookUrl: string;
    isCodEnabled?: boolean;
    isBkashEnabled?: boolean;
    isNagadEnabled?: boolean;
    isRocketEnabled?: boolean;
    isBankEnabled?: boolean;
    checkoutWarningText?: string;
    smsTemplateStart?: string;
    smsTemplateEnd?: string;
    isSmsConfirmEnabled?: boolean;
    isReminderSmsEnabled?: boolean;
    isAiEnabled?: boolean;
    promoPopupEnabled?: boolean;
    promoPopupImage?: string;
    promoPopupLink?: string;
    productsUpdatedAt?: string;
    coupons?: any[];
  } | null>(null);
  // Sync Site Config
  useEffect(() => {
    if (isQuotaExceeded) return;
    const unsub = onSnapshot(doc(db, "config", "siteConfig"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setSiteConfig({
          couponCode: data.couponCode || "ISHOPBD5",
          isCouponPublic: data.isCouponPublic || false,
          whatsappNumber: data.whatsappNumber || "8801777600844",
          bkashNumber: data.bkashNumber || "01777600844",
          nagadNumber: data.nagadNumber || "01777600844",
          rocketNumber: data.rocketNumber || "01777600844-0",
          bankDetails: data.bankDetails || "Bank: DBBL, A/C: 123456789",
          aboutUs: data.aboutUs || "i SHOP BD (আই শপ বিডি) - আপনার বিশ্বস্ত অনলাইন প্ল্যাটফর্ম।",
          privacyPolicy: data.privacyPolicy || "আপনার ব্যক্তিগত গোপনীয়তাকে আমরা সম্মান করি। আমাদের ওয়েবসাইটে দেওয়া আপনার সকল তথ্য (যেমন: নাম, ফোন নাম্বার, ঠিকানা) সম্পূর্ণ নিরাপদ।",
          refundPolicy: data.refundPolicy || "পণ্য হাতে পাওয়ার পর কোনো সমস্যা থাকলে ২৪ ঘন্টার মধ্যে জানান...",
          termsAndConditions: data.termsAndConditions || "আমাদের ওয়েবসাইট ব্যবহার করার জন্য আপনাকে ধন্যবাদ। অর্ডার করার মাধ্যমে আমরা আমাদের ডেলিভারি ও পেমেন্ট শর্তাবলীর সাথে একমত পোষণ করেছেন",
checkoutWarningText: data.checkoutWarningText !== undefined ? data.checkoutWarningText : "প্রিয় গ্রাহক, ক্যাশ অন ডেলিভারিতে অর্ডার করার আগে দয়া করে নিশ্চিত হোন যে প্রোডাক্টটি আপনার প্রয়োজন এবং আপনি তা রিসিভ করবেন। অনাকাঙ্ক্ষিত রিটার্ন এড়াতে আপনার সহযোগিতা আমাদের একান্ত কাম্য।",
          supportPhone1: data.supportPhone1 || "01777-600844",
          supportPhone2: data.supportPhone2 || "01977-600844",
          isAiEnabled: data.isAiEnabled !== undefined ? data.isAiEnabled : false,
          facebookUrl: data.facebookUrl || "https://facebook.com/ishopbd",
          isCodEnabled: data.isCodEnabled !== undefined ? data.isCodEnabled : true,
          isBkashEnabled: data.isBkashEnabled !== undefined ? data.isBkashEnabled : true,
          isNagadEnabled: data.isNagadEnabled !== undefined ? data.isNagadEnabled : true,
          isRocketEnabled: data.isRocketEnabled !== undefined ? data.isRocketEnabled : true,
          isBankEnabled: data.isBankEnabled !== undefined ? data.isBankEnabled : true,
          smsTemplateStart: data.smsTemplateStart || "",
          smsTemplateEnd: data.smsTemplateEnd || "",
          isSmsConfirmEnabled: data.isSmsConfirmEnabled !== undefined ? data.isSmsConfirmEnabled : true,
          isReminderSmsEnabled: data.isReminderSmsEnabled !== undefined ? data.isReminderSmsEnabled : true,
          computerAppUrl: data.computerAppUrl || "",
          androidAppUrl: data.androidAppUrl || "",
          iphoneAppUrl: data.iphoneAppUrl || "",
          promoPopupEnabled: data.promoPopupEnabled || false,
          promoPopupImage: data.promoPopupImage || "",
          promoPopupLink: data.promoPopupLink || "",
          productsUpdatedAt: data.productsUpdatedAt || "", coupons: Array.isArray(data.coupons) ? data.coupons : [],
        });
      } else {
        const defaultConfig = {
          couponCode: "ISHOPBD5",
          isCouponPublic: false,
          whatsappNumber: "8801777600844",
          bkashNumber: "01777600844",
          nagadNumber: "01777600844",
          rocketNumber: "01777600844-0",
          bankDetails: "Bank: DBBL, A/C: 123456789",
          isCodEnabled: true,
          isBkashEnabled: true,
          isNagadEnabled: true,
          isRocketEnabled: true,
          isBankEnabled: true,
          aboutUs: "i SHOP BD (আই শপ বিডি) - আপনার বিশ্বস্ত অনলাইন প্ল্যাটফর্ম। আমরা সুলভ মূল্যে সর্বোচ্চ মানের ইলেকট্রনিক গ্যাজেট, স্মার্ট এক্সেসরিজ এবং হোম অ্যাপ্লায়েন্স নিশ্চিত করি।",
          privacyPolicy: "আপনার ব্যক্তিগত গোপনীয়তাকে আমরা সম্মান করুন আমাদের ওয়েবসাইটে দেওয়া আপনার সকল তথ্য (যেমন: নাম, ফোন নাম্বার, ঠিকানা) সম্পূর্ণ নিরাপদ।",
          refundPolicy: "পণ্য হাতে পাওয়া পর কোনো সমস্যা থাকলে ২৪ ঘন্টার মধ্যে আমাদের সাথে যোগাযোগ করুন। সঠিক প্রমাণ সাপেক্ষে আমরা দ্রুত রিফান্ড বা এক্সচেঞ্জ করে থাকি",
          termsAndConditions: "আমাদের ওয়েবসাইট ব্যবহার করুন জন্য আপনাকে ধন্যবাদ। অর্ডার করুন মাধ্যমে আমরা আমাদের ডেলিভারি ও পেমেন্ট শর্তাবলীর সাথে একমত পোষণ করেছেন",
checkoutWarningText: "প্রিয় গ্রাহক, ক্যাশ অন ডেলিভারিতে অর্ডার করার আগে দয়া করে নিশ্চিত হোন যে প্রোডাক্টটি আপনার প্রয়োজন এবং আপনি তা রিসিভ করবেন। অনাকাঙ্ক্ষিত রিটার্ন এড়াতে আপনার সহযোগিতা আমাদের একান্ত কাম্য।",
          supportPhone1: "01777-600844",
          supportPhone2: "01977-600844",
          facebookUrl: "https://facebook.com/ishopbd",
          isAiEnabled: false,
          smsTemplateStart: "",
          smsTemplateEnd: "",
          isSmsConfirmEnabled: true,
          isReminderSmsEnabled: true,
          computerAppUrl: "",
          androidAppUrl: "",
          iphoneAppUrl: "",
          promoPopupEnabled: false,
          promoPopupImage: "",
          promoPopupLink: "",
          productsUpdatedAt: "", coupons: [],
        } as any;
        setSiteConfig(defaultConfig);
      }
    }, (err) => {
       handleFirestoreError(err, OperationType.GET, "config/siteConfig");
       // Silently handle permission denied for config if it's not crucial, or log it
       console.warn("Config sync error:", err);
    });
    return () => unsub();
  }, [isQuotaExceeded]);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  const [showPromoPopup, setShowPromoPopup] = useState(false);




  useEffect(() => {
    if (siteConfig?.promoPopupEnabled && siteConfig?.promoPopupImage) {
      const hasShown = sessionStorage.getItem('promo_popup_shown');
      if (!hasShown) {
        const timer = setTimeout(() => {
          setShowPromoPopup(true);
        }, 1500);
        return () => clearTimeout(timer);
      }
    }
  }, [siteConfig]);

  const [showInstallPrompt, setShowInstallPrompt] = useState(false);

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallPrompt(true);
    };
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallPWA = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    console.log("PWA install choice outcome:", outcome);
    setDeferredPrompt(null);
    setShowInstallPrompt(false);
  };

  const [showPushPrompt, setShowPushPrompt] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      if (Notification.permission === "default") {
        const dismissed = sessionStorage.getItem("push_prompt_dismissed");
        if (!dismissed) {
          const timer = setTimeout(() => setShowPushPrompt(true), 2500);
          return () => clearTimeout(timer);
        }
      }
    }
  }, [user]);

  const handleEnablePushNotifications = async () => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setShowPushPrompt(false);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        if (user?.uid) {
          await requestPushPermission(user.uid);
        }
        toast.success("🔔 নোটিফিকেশন সফলভাবে চালু হয়েছে!");
      } else {
        toast("নোটিফিকেশন অনুমতি দেওয়া হয়নি।");
      }
    } catch (err) {
      console.warn("Push error:", err);
    }
  };

  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminPasswordError, setAdminPasswordError] = useState(false);
  const [adminViewMode, setAdminViewMode] = useState<"full" | "support_only">("full");
  const chatEndRef = useRef<HTMLDivElement>(null);
  const adminChatEndRef = useRef<HTMLDivElement>(null);
  const [blacklist, setBlacklist] = useState<string[]>(() => {
    const saved = localStorage.getItem("ishopbd_blacklist");
    return saved ? JSON.parse(saved) : [];
  });
  const [courierReports, setCourierReports] = useState<Record<string, CourierFraudReport>>(() => {
    try {
      const saved = localStorage.getItem("ishopbd_courier_reports_v1");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") return parsed;
      }
    } catch {}
    return {};
  });
  const courierReportsRef = useRef<Record<string, CourierFraudReport>>({});
  useEffect(() => {
    courierReportsRef.current = courierReports;
    try {
      localStorage.setItem("ishopbd_courier_reports_v1", JSON.stringify(courierReports));
    } catch {}
  }, [courierReports]);
  const autoCheckedCourierPhonesRef = useRef<Set<string>>(new Set());
  const courierCheckInFlightRef = useRef<Set<string>>(new Set());
  const autoCheckPausedUntilRef = useRef<number>(0);
  const [autoCourierRetryTick, setAutoCourierRetryTick] = useState(0);
  const [loadingCourierReports, setLoadingCourierReports] = useState<Record<string, boolean>>({});
  const [isCourierHistoryModalOpen, setIsCourierHistoryModalOpen] = useState(false);
  const [courierModalPhone, setCourierModalPhone] = useState("");
  const checkCourierReport = async (phone: string, forceRefresh = false) => {
    if (!phone) return;
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    const normalizedPhone = normalizeBdPhone(phone) || cleanPhone;
    if (!normalizedPhone) return;
    // A check already running for this number: a second tap must not spend another search.
    if (courierCheckInFlightRef.current.has(normalizedPhone)) return;
    courierCheckInFlightRef.current.add(normalizedPhone);
    autoCheckedCourierPhonesRef.current.add(normalizedPhone);
    setLoadingCourierReports(prev => ({
      ...prev,
      [phone]: true,
      ...(cleanPhone ? { [cleanPhone]: true } : {}),
      [normalizedPhone]: true,
    }));
    try {
      const headers = await getAdminAuthHeaders(false);
      const refreshSuffix = forceRefresh ? "?refresh=1" : "";
      const response = await axios.get(`/api/courier/steadfast/fraud/${encodeURIComponent(normalizedPhone)}${refreshSuffix}`, { headers });
      if (response.data?.notChecked) return;
      const parsedData = parseClientCourierFraudReport(response.data);
      if (parsedData && forceRefresh) {
        const used = Number(response.data?.checksToday) || 0;
        toast.success(
          response.data?.cached
            ? "এইমাত্র চেক করা ফলাফল দেখানো হলো (নতুন সার্চ খরচ হয়নি)"
            : `Steadfast চেক হয়েছে${used ? ` · আজ ${used}টি সার্চ` : ""}`,
        );
      }
      if (parsedData) {
        setCourierReports(prev => ({
          ...prev,
          [phone]: parsedData,
          ...(cleanPhone ? { [cleanPhone]: parsedData } : {}),
          [normalizedPhone]: parsedData,
        }));
      } else {
        const errorMsg = response.data?.error || response.data?.message || "কুরিয়ার ডাটা পাওয়া যায়নি";
        toast.error(errorMsg);
      }
    } catch (err: any) {
      console.error("Error checking courier report:", err);
      const errMsg =
        err.response?.status === 429
          ? "Steadfast-এর সার্চ লিমিট (সর্বোচ্চ ১০টি) সাময়িকভাবে পূর্ণ হয়েছে; কিছুক্ষণ পর আবার চেষ্টা করুন"
          : err.response?.data?.error || err.response?.data?.message || "কুরিয়ার ডাটা ফেচ করতে সমস্যা হয়েছে";
      toast.error(errMsg);
    } finally {
      courierCheckInFlightRef.current.delete(normalizedPhone);
      setLoadingCourierReports(prev => ({
        ...prev,
        [phone]: false,
        ...(cleanPhone ? { [cleanPhone]: false } : {}),
        [normalizedPhone]: false,
      }));
    }
  };
  type LangCode = "en" | "bn";
  const [language, setLanguage] = useState<LangCode>("en");
  const languageList: { code: LangCode; label: string; native: string }[] = [
    { code: "en", label: "English", native: "English" },
    { code: "bn", label: "Bengali", native: "বাংলা" },
  ];
  const t = (bnText: string, enText: string, arText?: string, urText?: string) => {
    return enText || bnText;
  };
  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError("অবস্থান খুঁজে পাওয়া যায়নি। দয়া করে লোকেশন পারমিশন দিন।");
      return;
    }
    setIsDetectingLocation(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        // Dhaka boundaries: Lat 23.65 - 23.95, Lon 90.30 - 90.55
        if (
          latitude >= 23.65 &&
          latitude <= 23.95 &&
          longitude >= 90.30 &&
          longitude <= 90.55
        ) {
          setDeliveryArea("inside");
        } else {
          setDeliveryArea("outside");
        }
        setIsDetectingLocation(false);
      },
      (error) => {
        console.error("Geolocation error:", error);
        // Fallback to inside Dhaka as a default if fails, or outside? 
        // Let's default to inside and show error message
        setLocationError("অবস্থান খুঁজে পাওয়া যায়নি। দয়া করে লোকেশন পারমিশন দিন।");
        setIsDetectingLocation(false);
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  }, []);
  // Category translation helper
  useEffect(() => {
    if (isCheckoutOpen) {
      detectLocation();
    }
  }, [isCheckoutOpen, detectLocation]);
  const tc = (name: string) => {
const maps: any = { "Charger Fan": { bn: "চার্জার ফ্যান", en: "Charger Fan", ar: "مروحة شحن", ur: "چارجر پنکھا" }, "Handheld Fan": { bn: "হ্যান্ডহোল্ড ফ্যান", en: "Handheld Fan", ar: "مروحة محمولة", ur: "ہینڈ ہیلڈ پنکھا" }, "Smart Watch": { bn: "স্মার্ট ওয়াচ", en: "Smart Watch", ar: "ساعة ذكية", ur: "سمارٹ واچ" }, "Headphone": { bn: "হেডফোন", en: "Headphone", ar: "سماعة رأس", ur: "ہیڈ فون" }, "Earbuds": { bn: "ইয়ারবাডস", en: "Earbuds", ar: "سماعات أذن", ur: "ایئربڈز" }, "Mobile Accessories": { bn: "মোবাইল এক্সেসরিজ", en: "Mobile Accessories", ar: "إكسسوارات الجوال", ur: "موبائل لوازمات" }, "Gadgets": { bn: "গ্যাজেটস", en: "Gadgets", ar: "أدوات ذكية", ur: "گیجٹس" } };
    const entry = maps[name];
    if (entry) {
      if (language === "bn") return entry.bn;
      if (language === "ar") return entry.ar;
      if (language === "ur") return entry.ur;
      return entry.en;
    }
    return name;
  };
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [isAppDownloadModalOpen, setIsAppDownloadModalOpen] = useState(false);
  const [isCartDrawerOpen, setIsCartDrawerOpen] = useState(false);
  const [isMobileCategoryDrawerOpen, setIsMobileCategoryDrawerOpen] = useState(false);
  // Mobile: search box is hidden until the search icon in the category bar is tapped
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  useEffect(() => {
    if (isMobileSearchOpen) {
      setTimeout(() => (document.getElementById("mobile-search-input") as HTMLInputElement | null)?.focus(), 50);
    }
  }, [isMobileSearchOpen]);
  const [activeCategoryNavDropdown, setActiveCategoryNavDropdown] = useState<string | null>(null);
  const [categoryPopupLeft, setCategoryPopupLeft] = useState(8);
  // Optimized helper to get customer stats based on phone
  const customerStatsMap = useMemo(() => {
    const stats: Record<string, { delivered: number; cancelled: number; isBlacklisted: boolean; total: number }> = {};
    orderHistory.forEach((order) => {
      const phone = order.customerPhone;
      if (!phone) return;
      if (!stats[phone]) {
        stats[phone] = { 
          delivered: 0, 
          cancelled: 0, 
          isBlacklisted: blacklist.includes(phone),
          total: 0 
        };
      }
      stats[phone].total++;
      if (order.status === "delivered") stats[phone].delivered++;
      if (order.status === "cancelled") stats[phone].cancelled++;
    });
    return stats;
  }, [orderHistory, blacklist]);
  const getCustomerStats = (phone: string) => {
    return customerStatsMap[phone] || {
      delivered: 0,
      cancelled: 0,
      isBlacklisted: blacklist.includes(phone),
      total: 0,
    };
  };
  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      const visibleIds = filteredOrders.slice(0, adminOrdersLimit).map(o => o.id);
      setSelectedOrderIds(visibleIds);
    } else {
      setSelectedOrderIds([]);
    }
  };
  const handleSelectOrder = (e: any, id: string) => {
    e.stopPropagation();
    setSelectedOrderIds(prev => 
      prev.includes(id) ? prev.filter(orderId => orderId !== id) : [...prev, id]
    );
  };
  const handleBulkPrintStickers = () => {
    if (selectedOrderIds.length === 0) return;
    const selectedOrders = filteredOrders.filter(o => selectedOrderIds.includes(o.id));
    const ordersToPrint = selectedOrders.length > 0 ? selectedOrders : orderHistory.filter(o => selectedOrderIds.includes(o.id));
    printBulkOrderStickers(ordersToPrint, siteConfig);
  };
  const handleBulkSendToSteadfast = async () => {
    if (selectedOrderIds.length === 0) return;
    
    if (!adminKeys?.steadfastApiKey || !adminKeys?.steadfastSecretKey) {
      toast.error("Steadfast API Key or Secret Key missing! Please configure them in Settings first.", { duration: 5000 });
      return;
    }
    toast.loading("Steadfast এ অর্ডার এন্ট্রি করা হচ্ছে...");
    
    try {
      const payloadOrders = selectedOrderIds.map(id => {
        const order = orderHistory.find(o => o.id === id);
        if (!order) return null;
        const items = Array.isArray(order?.items) ? order.items : [];
        const itemSummary = items.map((it: any) => {
          const name = it?.product?.name || it?.name || "Item";
          const color = it?.color && it.color !== 'N/A' ? it.color : '';
          const size = it?.size && it.size !== 'N/A' ? it.size : '';
          const variantParts = [color, size].filter(Boolean).join('/');
          const variantStr = variantParts ? ` (${variantParts})` : '';
          return `${name}${variantStr} x${it.quantity || 1}`;
        }).join(", ");
        const note = itemSummary ? `${itemSummary} | #${String(order?.displayId || order?.id || '').slice(-6)}` : `Invoice: #${order?.id}`;
        return {
          id: order.id,
          invoice: order.id,
          recipient_name: order.customerName,
          recipient_phone: order.customerPhone,
          recipient_address: order.address,
          cod_amount: order.codAmount !== undefined ? order.codAmount : order.total,
          note: note
        };
      }).filter(Boolean);
      const headers = await getAdminAuthHeaders(true);
      const response = await fetch("/api/courier/steadfast/bulk", {
        method: "POST",
        headers,
        body: JSON.stringify({
          apiKey: adminKeys?.steadfastApiKey || "",
          secretKey: adminKeys?.steadfastSecretKey || "",
          orders: payloadOrders
        })
      });
      const data = await response.json();
      toast.dismiss();
      if (data.success && data.processedOrders) {
        let successCount = 0;
        let failCount = 0;
        for (const result of data.processedOrders) {
          if (result.success) {
            successCount++;
            await updateDoc(doc(db, "orders", result.id), {
              status: "shipped",
              courierTrackingId: result.trackingId,
              trackingId: result.trackingId,
              ...(result.consignmentId ? { courierConsignmentId: result.consignmentId } : {}),
              courierName: "Steadfast",
              courierStatus: "in_review",
              steadfastStatus: "in_review",
              courierStatusNormalized: "booked",
              courierStatusLabel: "In Review (Booked)",
              courierTrackingMessage: "Parcel booked with Steadfast courier",
              courierHistory: [{
                status: "in_review",
                label: "In Review (Booked)",
                category: "booked",
                message: "Parcel booked with Steadfast courier",
                source: "ADMIN_BOOKING",
                timestamp: new Date().toISOString(),
              }],
              couriers: {
                service: "Steadfast",
                trackingId: result.trackingId,
                ...(result.consignmentId ? { consignmentId: result.consignmentId } : {}),
              },
              updatedAt: serverTimestamp(),
            });
            const originalOrder = orderHistory.find(o => o.id === result.id);
            if (originalOrder && originalOrder.userId) {
              sendPushToUser(originalOrder.userId, "অর্ডার আপডেট", "আপনার অর্ডারটি কুরিয়ারে পাঠানো হয়েছে (Steadfast)", "/profile");
            }
          } else {
            failCount++;
            console.error(`Steadfast failed for ${result.id}:`, result.error);
          }
        }
        if (successCount > 0) {
          toast.success(`${successCount} টা অর্ডার সফলভাবে Steadfast এ পাঠানো হয়েছে!`);
          setSelectedOrderIds([]); 
        }
        if (failCount > 0) {
          toast.error(`${failCount} টা অর্ডার Steadfast এ পাঠাতে ব্যর্থ হয়েছে!`);
        }
      } else {
        toast.error(data.error || "Steadfast এ পাঠাতে ব্যর্থ হয়েছে!");
      }
    } catch (error: any) {
      toast.dismiss();
      toast.error("সার্ভার এরর: " + (error?.message || error || "Steadfast এ পাঠানো যায়নি!"));
      console.error(error);
    }
  };
  const handleVerifyAdminPassword = async () => {
    if (!user) {
      toast.error("দয়া করে আগে লগ ইন করুন।");
      return;
    }
    const inputPass = adminPasswordInput.trim();
    if (!inputPass) {
      toast.error("পাসওয়ার্ড লিখুন।");
      return;
    }
    const userEmail = (user.email || "").toLowerCase().trim();
    const cleanEmail = userEmail.endsWith("@mobile.user") ? userEmail.replace("@mobile.user", "") : userEmail;
    
    // Master check
    const masterEmailsLower = masterEmails.map(e => e.toLowerCase().trim());
    const isMaster = masterEmailsLower.includes(userEmail) || masterEmailsLower.includes(cleanEmail) || isMasterAdmin;
    const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
    // Priority 1: Master Admin - verify via server-side API (password never in client)
    if (isMaster || isLocalhost) {
      try {
        const res = await fetch("/api/verify-admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password: inputPass, isMasterEmail: true }),
        });
        const result = await res.json();
        if (result.success) {
          localStorage.setItem(`admin_verified_${user.uid}`, "true");
          sessionStorage.setItem(`admin_verified_${user.uid}`, "true");
          sessionStorage.setItem("ishopbd_admin_token", inputPass);
          localStorage.setItem("ishopbd_admin_token", inputPass);
          setIsAdminVerified(true);
          setIs2FAPending(false);
          setAdminPasswordError(false);
          setAdminPasswordInput("");
          toast.success("Master access verified successfully.");
          return;
        } else {
          setAdminPasswordError(true);
          toast.error("Master password is incorrect. Please enter the correct password.");
          return;
        }
      } catch {
        setAdminPasswordError(true);
        toast.error("Could not verify with server. Please try again.");
        return;
      }
    }
    // Priority 2: Direct match in admin list
    const found = findMatchingAdminRecord(adminList, user);
    if (found && found.password && found.password.trim() === inputPass) {
      // Check for 2FA if enabled
      if (found.require2FA && found.phone) {
        setIs2FAPending(true);
        setAdminPasswordError(false);
        toast("Sending verification code to your phone...");
        handleSendAdminOTP(); // Trigger OTP automatically if possible
        return;
      }
      localStorage.setItem(`admin_verified_${user.uid}`, "true");
      sessionStorage.setItem(`admin_verified_${user.uid}`, "true");
      setIsAdminVerified(true);
      setAdminPasswordError(false);
      setAdminPasswordInput("");
      toast.success("Verification successful.");
    } else {
      setAdminPasswordError(true);
      toast.error("Incorrect password! Try again.");
    }
  };
  const toggleBlacklist = (phone: string) => {
    setBlacklist((prev) => {
      const isBlacklisted = prev.includes(phone);
      let next;
      if (isBlacklisted) {
        next = prev.filter((p) => p !== phone);
      } else {
        next = [...prev, phone];
      }
      localStorage.setItem("ishopbd_blacklist", JSON.stringify(next));
      return next;
    });
  };
  const [tempSelectedColor, setTempSelectedColor] = useState<string | null>(
    null,
  );
  const [tempSelectedSize, setTempSelectedSize] = useState<string | null>(null);
  const [colorValError, setColorValError] = useState(false);
  const [sizeValError, setSizeValError] = useState(false);
  useEffect(() => {
    if (userProfile) {
      if (userProfile.phone && !checkoutPhone) setCheckoutPhone(typingBdPhone(userProfile.phone));
      if ((userProfile.displayName || userProfile.name) && !checkoutName) setCheckoutName(userProfile.displayName || userProfile.name);
      if (userProfile.address && !checkoutAddress) setCheckoutAddress(userProfile.address);
      if (userProfile.district && !checkoutDistrict) setCheckoutDistrict(userProfile.district);
      if (userProfile.thana && !checkoutThana) setCheckoutThana(userProfile.thana);
      if (userProfile.phone && !inlineOrderPhone) setInlineOrderPhone(typingBdPhone(userProfile.phone));
      if ((userProfile.displayName || userProfile.name) && !inlineOrderName) setInlineOrderName(userProfile.displayName || userProfile.name);
      if (userProfile.address && !inlineOrderAddress) setInlineOrderAddress(userProfile.address);
    } else if (savedProfiles && savedProfiles.length > 0) {
      const p = savedProfiles[0];
      if (p.phone && !checkoutPhone) setCheckoutPhone(typingBdPhone(p.phone));
      if (p.name && !checkoutName) setCheckoutName(p.name);
      if (p.address && !checkoutAddress) setCheckoutAddress(p.address);
      if (p.district && !checkoutDistrict) setCheckoutDistrict(p.district);
      if (p.thana && !checkoutThana) setCheckoutThana(p.thana);
      if (p.phone && !inlineOrderPhone) setInlineOrderPhone(typingBdPhone(p.phone));
      if (p.name && !inlineOrderName) setInlineOrderName(p.name);
      if (p.address && !inlineOrderAddress) setInlineOrderAddress(p.address);
    }
  }, [userProfile, savedProfiles]);

  const [tempSelectedQty, setTempSelectedQty] = useState(1);
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (selectedProduct) {
        let inlineSessionId = localStorage.getItem("ishopbd_inline_session_id");
        if (!inlineSessionId) {
          inlineSessionId = "inline_" + Date.now().toString() + "_" + Math.random().toString(36).substring(2, 9);
          localStorage.setItem("ishopbd_inline_session_id", inlineSessionId);
        }

        const resolvedPhone = (
          inlineOrderPhone?.trim() || 
          userProfile?.phone?.trim() || 
          user?.phoneNumber?.trim() || 
          (savedProfiles?.[0]?.phone ? savedProfiles[0].phone.trim() : "") || 
          ""
        ).trim();

        const resolvedName = (
          inlineOrderName?.trim() || 
          userProfile?.displayName?.trim() || 
          userProfile?.name?.trim() || 
          user?.displayName?.trim() || 
          (savedProfiles?.[0]?.name ? savedProfiles[0].name.trim() : "") || 
          ""
        ).trim();

        const resolvedAddress = (
          inlineOrderAddress?.trim() || 
          userProfile?.address?.trim() || 
          (savedProfiles?.[0]?.address ? savedProfiles[0].address.trim() : "") || 
          ""
        ).trim();

        const resolvedDistrict = inlineOrderDistrict || userProfile?.district || savedProfiles?.[0]?.district || "";
        const resolvedThana = inlineOrderThana || userProfile?.thana || savedProfiles?.[0]?.thana || "";

        const cleanInlinePhone = normalizeBdPhone(resolvedPhone);
        if (cleanInlinePhone.length >= 6) {
          const itemPrice = getProductPrice(selectedProduct, tempSelectedQty);
          setDoc(doc(db, "incomplete_orders", inlineSessionId), {
            phone: cleanInlinePhone,
            name: resolvedName || "অজ্ঞাত ক্রেতা",
            address: resolvedAddress,
            district: resolvedDistrict,
            thana: resolvedThana,
            items: [{
              id: selectedProduct.id,
              name: selectedProduct.name,
              price: itemPrice,
              quantity: tempSelectedQty,
              color: tempSelectedColor || null,
              size: tempSelectedSize || null,
              image: selectedProduct.image || selectedProduct.images?.[0] || ""
            }],
            totalAmount: itemPrice * tempSelectedQty,
            updatedAt: serverTimestamp(),
            date: new Date().toLocaleString("bn-BD"),
            type: "inline_checkout",
            attribution: getStoredAttribution(),
            sessionId: inlineSessionId,
            smsSent: false
          }, { merge: true }).catch(console.error);
        }
      }
    }, 250);
    return () => clearTimeout(timeoutId);
  }, [inlineOrderPhone, inlineOrderName, inlineOrderAddress, inlineOrderDistrict, inlineOrderThana, selectedProduct, tempSelectedQty, tempSelectedColor, tempSelectedSize, userProfile, user, savedProfiles]);

  // Landing Page Order Tracker
  useEffect(() => {
    const syncLandingIncompleteOrder = () => {
      const cleanLandingPhone = normalizeBdPhone(landingPhone || '');
      const landingSessionId = localStorage.getItem("ishopbd_landing_session_id") || ("landing_" + Date.now().toString() + "_" + Math.random().toString(36).substring(2, 9));
      localStorage.setItem("ishopbd_landing_session_id", landingSessionId);

      if (landingProduct && cleanLandingPhone.length >= 6) {
        setDoc(doc(db, "incomplete_orders", landingSessionId), {
          phone: cleanLandingPhone,
          name: landingName && landingName.trim().length > 0 ? landingName.trim() : "অজ্ঞাত ক্রেতা",
          address: landingAddress && landingAddress.trim().length > 0 ? landingAddress.trim() : "",
          district: landingDistrict || "",
          thana: landingThana || "",
          items: [{
            id: landingProduct.id,
            name: landingProduct.name,
            price: landingProduct.price || 0,
            quantity: 1,
            image: landingProduct.image || ""
          }],
          totalAmount: landingProduct.price || 0,
          updatedAt: serverTimestamp(),
          date: new Date().toLocaleString("bn-BD"),
          type: "landing_checkout",
          attribution: getStoredAttribution(),
          sessionId: landingSessionId,
          smsSent: false
        }, { merge: true }).catch(console.error);
      }
    };

    const timeoutId = setTimeout(syncLandingIncompleteOrder, 300);
    const handleVisibilityOrHide = () => {
      if (document.visibilityState === 'hidden') {
        syncLandingIncompleteOrder();
      }
    };
    window.addEventListener('pagehide', syncLandingIncompleteOrder);
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener('pagehide', syncLandingIncompleteOrder);
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
    };
  }, [landingPhone, landingName, landingAddress, landingDistrict, landingThana, landingProduct]);
  const [wholesaleSizeQty, setWholesaleSizeQty] = useState<Record<string, number>>({});
  const [isDeliveryInfoOpen, setIsDeliveryInfoOpen] = useState(false);
  const [modalDisplayImage, setModalDisplayImage] = useState<string | null>(
    null,
  );
  const [isDescriptionExpanded, setIsDescriptionExpanded] = useState(false);
  const [userInteractedWithGallery, setUserInteractedWithGallery] =
    useState(false);
  const [reviewForm, setReviewForm] = useState<{
    rating: number;
    comment: string;
    images: string[];
    guestName?: string;
  }>({ rating: 5, comment: "", images: [], guestName: "" });
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [activeReviews, setActiveReviews] = useState<Review[]>([]);
  const [isReviewsLoading, setIsReviewsLoading] = useState(false);
  const [adminReviews, setAdminReviews] = useState<Review[]>([]);
  const [isAdminReviewsLoading, setIsAdminReviewsLoading] = useState(false);
  const [isSyncingData, setIsSyncingData] = useState(false);
  useEffect(() => {
    if (!isProductDetailsOpen) {
      setWholesaleSizeQty({});
    }
  }, [isProductDetailsOpen]);
  const trendingProducts = useMemo(() => {
    const explicitlyTrending = products.filter((p) => p.isTrending && !p.deleted && p.isPublished !== false);
    if (explicitlyTrending.length > 0) {
      return explicitlyTrending.sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });
    }
    // Fallback to latest products if no trending flag is set
    return [...products]
      .filter(p => !p.deleted && p.isPublished !== false)
      .sort((a, b) => {
        const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return dateB - dateA;
      });
  }, [products]);
  useEffect(() => {
    if (trendingProducts.length <= 4) return;
    
    const timer = setInterval(() => {
      setTrendingIndices((prev) => {
        const next = [...prev];
        const slotToUpdate = Math.floor(Math.random() * 4); // Random slot or sequential? User said sequential but maybe random feels better.
        // Let's use sequential as requested: "একটার পর একটা"
        
        setActiveTrendingSlot(currentSlot => {
          const nextSlot = (currentSlot + 1) % 4;
          
          // Logic to find a next index not currently in 'prev'
          let nextVal = (Math.max(...prev) + 1) % trendingProducts.length;
          while (prev.includes(nextVal) && trendingProducts.length > 4) {
            nextVal = (nextVal + 1) % trendingProducts.length;
          }
          
          next[currentSlot] = nextVal;
          return nextSlot;
        });
        
        return next;
      });
    }, 4000); // Change one product every 4 seconds
    return () => clearInterval(timer);
  }, [trendingProducts.length]);
  const filteredOrders = useMemo(() => {
    return orderHistory.filter((order) => {
      // Exclude soft-deleted orders from active lists
      if (order.deleted) return false;
      // Separate pre-orders and regular orders
      const isPreOrder = (order.isPreOrder || order.items?.some((i: any) => i.product?.isComingSoon)) && order.status === "pending";
      if (showOnlyPreOrders) {
        if (!isPreOrder) return false;
      } else {
        if (isPreOrder) return false;
      }
      // Status Filtering
      if (selectedOrderStatusFilter !== "all") {
        if (order.status !== selectedOrderStatusFilter) return false;
      }
      // Area Filtering
      if (adminOrderAreaFilter !== "all") {
        if (adminOrderAreaFilter === "inside" && order.deliveryArea !== "inside") return false;
        if (adminOrderAreaFilter === "outside" && order.deliveryArea !== "outside") return false;
      }
      // Date Filtering
      if (adminStartDate || adminEndDate) {
        let orderTime = 0;
        if (order.createdAt) {
          orderTime = typeof order.createdAt === 'string' 
            ? new Date(order.createdAt).getTime() 
            : (order.createdAt.seconds ? order.createdAt.seconds * 1000 : (order.createdAt.toMillis?.() || 0));
        } else if (order.date) {
           // fallback if only string date is available (e.g. 15-10-2023)
           const parts = order.date.split(/[-/]/);
           if (parts.length >= 3) {
             // Assuming DD-MM-YYYY or MM-DD-YYYY
             // Let's just try to parse it
             orderTime = new Date(order.date).getTime();
           }
        }
        
        if (orderTime && !isNaN(orderTime)) {
          if (adminStartDate) {
            const start = new Date(adminStartDate);
            start.setHours(0, 0, 0, 0);
            if (orderTime < start.getTime()) return false;
          }
          if (adminEndDate) {
            const end = new Date(adminEndDate);
            end.setHours(23, 59, 59, 999);
            if (orderTime > end.getTime()) return false;
          }
        }
      }
      if (!orderSearchQuery) return true;
      const normalizedQuery = orderSearchQuery
        .replace(/[০-৯]/g, (d: string) => "০১২৩৪৫৬৭৮৯".indexOf(d).toString())
        .toLowerCase()
        .replace(/^[#\s]+/, "")
        .trim();

      if (!normalizedQuery) return true;

      const phone = String(order.customerPhone || "").toLowerCase();
      const id = String(order.id || "").toLowerCase();
      const orderId = String(order.orderId || "").toLowerCase();
      const shortId = String(order.shortId || "").toLowerCase();
      const name = String(order.customerName || "").toLowerCase();

      return (
        phone.includes(normalizedQuery) ||
        id.includes(normalizedQuery) ||
        orderId.includes(normalizedQuery) ||
        shortId.includes(normalizedQuery) ||
        name.includes(normalizedQuery) ||
        String(order.courierTrackingId || order.trackingId || order.couriers?.trackingId || "").toLowerCase().includes(normalizedQuery) ||
        String(order.courierConsignmentId || order.couriers?.consignmentId || "").toLowerCase().includes(normalizedQuery) ||
        String(order.courierName || order.couriers?.service || "").toLowerCase().includes(normalizedQuery)
      );
    });
  }, [orderHistory, orderSearchQuery, showOnlyPreOrders, adminStartDate, adminEndDate, selectedOrderStatusFilter]);
  const deletedOrders = useMemo(() => {
    return orderHistory.filter((order) => order.deleted === true);
  }, [orderHistory]);

  const masterEmails = useMemo(() => [
    "islamicsoktitv@gmail.com", 
    "bonieaminrony@gmail.com",
    "ishopbd.online@gmail.com",
    "ifilmbd2025@gmail.com",
    "ifilmbd2025@gmail.com".toLowerCase().trim() // redundant but safe
  ], []);
  const [isAdminDocLoading, setIsAdminDocLoading] = useState(true);
  const [myAdminDoc, setMyAdminDoc] = useState<AdminUser | null>(null);
  // Fetch user's own admin document for role check
  useEffect(() => {
    if (!user || isQuotaExceeded) {
      setMyAdminDoc(null);
      setIsAdminDocLoading(false);
      return;
    }
    let isMounted = true;
    const unsub = onSnapshot(doc(db, "admins", user.uid), (snap) => {
      if (!isMounted) return;
      if (snap.exists()) {
        setMyAdminDoc({ id: snap.id, ...snap.data() } as AdminUser);
      } else {
        setMyAdminDoc(null);
      }
      setIsAdminDocLoading(false);
    }, (err) => {
      if (!isMounted) return;
      if (err.code !== "permission-denied") {
        console.warn("My admin doc sync error:", err);
      }
      setIsAdminDocLoading(false);
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, [user, isQuotaExceeded]);
  const resolvedAdminAccess = useMemo(
    () => resolveAdminAccess({ user, myAdminDoc, adminList, masterEmails }),
    [user, myAdminDoc, adminList, masterEmails],
  );
  const isMasterAdmin = resolvedAdminAccess.isMasterAdmin;
  const handleSendAdminOTP = async () => {
    const userEmail = user?.email || "";
    const cleanEmail = userEmail.endsWith("@mobile.user") ? userEmail.replace("@mobile.user", "") : userEmail;
    const found = adminList.find((a) => (a.email === userEmail) || (a.id === userEmail) || (a.email === cleanEmail) || (a.id === cleanEmail));
    
    if (!found || !found.phone) {
      setAdminOTPError("Your admin profile does not have a phone number. Please add one in the admin panel.");
      return;
    }
    setIsSendingOTP(true);
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    setGeneratedOTP(code);
    try {
      const message = `নিরাপদ শপ বিডি এডমিন প্যানেল এ লগইন এর জন্য আপনার ভেরিফিকেশন কোডটি হলো: ${code}`;
      const response = await fetch("/api/send-sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: found.phone,
          message: message
        })
      });
      const result = await response.json();
      if (result.success) {
        setAdminOTPSent(true);
        setAdminOTPError("Your admin profile does not have a phone number. Please add one in the admin panel.");
      } else {
        setAdminOTPError("Verification code is incorrect.");
      }
    } catch (err) {
      console.error("OTP send error:", err);
      setAdminOTPError("Your admin profile does not have a phone number. Please add one in the admin panel.");
    } finally {
      setIsSendingOTP(false);
    }
  };
  const isAdmin = resolvedAdminAccess.isAdmin;
  useEffect(() => {
    if (!user || !isAdmin) return;
    setAdminViewMode(resolvedAdminAccess.adminViewMode);
  }, [user, isAdmin, resolvedAdminAccess.adminViewMode]);

  const [isAdminVerified, setIsAdminVerified] = useState(false);
  // The private coupon list, for checking website orders in the order details (admins only)
  const adminCouponsLive = useAdminCoupons(isAdminVerified);
  const adminCoupons = useMemo(() => adminCouponsLive ?? [], [adminCouponsLive]);
  /** true when the order adds up, or the admin chose to go on anyway */
  const confirmMispricedOrder = (order: any): boolean => {
    if (!order) return true;
    const problems = orderPriceProblems(order, products, adminCoupons);
    if (!problems.length) return true;
    return window.confirm(
      `সতর্কতা: এই অর্ডারের দাম সাইটের দামের সাথে মেলে না\n\n• ${problems.join("\n• ")}\n\nকাস্টমারের সাথে দাম নিশ্চিত করেছেন? তবুও এগিয়ে যেতে OK চাপুন।`,
    );
  };
  const [is2FAPending, setIs2FAPending] = useState(false);
  const [adminOTPInput, setAdminOTPInput] = useState("");
  const [adminOTPSent, setAdminOTPSent] = useState(false);
  const [adminOTPError, setAdminOTPError] = useState("");
  const [generatedOTP, setGeneratedOTP] = useState("");
  const [isSendingOTP, setIsSendingOTP] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminKeys, setAdminKeys] = useState<{
    steadfastApiKey?: string;
    steadfastSecretKey?: string;
    steadfastWebhookSecret?: string;
    geminiApiKey?: string;
    pathaoClientId?: string;
    pathaoClientSecret?: string;
    pathaoUsername?: string;
    pathaoPassword?: string;
    smsApiKey?: string;
    smsSenderId?: string;
  } | null>(null);
  useEffect(() => {
    if (!isAdminVerified) return;
    let isMounted = true;
    const fetchKeys = async () => {
      try {
        const keysDoc = await getDoc(doc(db, "admin_config", "keys"));
        if (keysDoc.exists() && isMounted) {
          const kData = keysDoc.data() as any;
          setAdminKeys({
            smsApiKey: kData.smsApiKey || "ZmxsvZfckGDXn7Pa2Tjj",
            smsSenderId: kData.smsSenderId || "8809648908219",
            ...kData
          });
          return;
        }
      } catch (err: any) {
        // Expected if signed in via password verification rather than Firebase Auth moderator
        if (err?.code === "permission-denied" || err?.message?.includes("Missing or insufficient permissions")) {
          try {
            const headers = await getAdminAuthHeaders(false);
            const res = await fetch("/api/admin/keys", { headers });
            if (res.ok) {
              const json = await res.json();
              if (json.success && json.keys && isMounted) {
                const kData = json.keys;
                setAdminKeys({
                  smsApiKey: kData.smsApiKey || "ZmxsvZfckGDXn7Pa2Tjj",
                  smsSenderId: kData.smsSenderId || "8809648908219",
                  ...kData
                });
                return;
              }
            }
          } catch (apiErr) {
            console.warn("API admin keys fetch fallback error:", apiErr);
          }
        } else {
          console.error("Failed to fetch admin keys:", err);
        }
      }
      if (isMounted) {
        setAdminKeys(prev => ({
          smsApiKey: "ZmxsvZfckGDXn7Pa2Tjj",
          smsSenderId: "8809648908219",
          ...prev
        }));
      }
    };
    fetchKeys();
    return () => {
      isMounted = false;
    };
  }, [isAdminVerified]);
  // Trigger AI Image Search
  const triggerImageSearch = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (file && siteConfig?.isAiEnabled) {
        try {
          toast.loading("ছবি স্ক্যান করা হচ্ছে (AI)...");
          
          const reader = new FileReader();
          reader.readAsDataURL(file);
          reader.onload = async () => {
            try {
              const base64 = (reader.result as string).split(',')[1];
              
              const response = await fetch("/api/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  message: "What product is this? Return 3-5 search keywords in English that best describe this item for an e-commerce search bar. Do not write full sentences.",
                  image: base64,
                  mimeType: file.type
                })
              });
              
              const data = await response.json();
              const keywords = data.reply || data.text || "";
              
              toast.dismiss();
              if (keywords.trim()) {
                setSearchInput(keywords.trim());
                toast.success("পণ্যটি সনাক্ত করা হয়েছে!");
              } else {
                toast.error("ছবি সনাক্ত করা যায়নি।");
              }
            } catch (err) {
              toast.dismiss();
              toast.error("সার্ভার এরর।");
            }
          };
        } catch (err) {
          toast.dismiss();
          toast.error("ছবি প্রসেস করতে সমস্যা হয়েছে।");
        }
      }
    };
    input.click();
  };

  // Run AI Natural Search via secure backend proxy
  useEffect(() => {
    if (!siteConfig?.isAiEnabled || !searchQuery.trim() || products.length === 0) {
      setAiSearchProductIds(null);
      return;
    }

    const runAiNaturalSearch = async () => {
      // Check if standard search yields 0 items
      const standardMatches = products.filter(p => {
        if (p.deleted || p.isPublished === false) return false;
        const name = p.name || "";
        const category = p.category || "";
        const code = p.code || "";
        return (
          name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          code.toLowerCase().includes(searchQuery.toLowerCase())
        );
      });

      const isNatural = searchQuery.split(' ').length > 2 || 
                        /দাম|টাকা|কম|ভালো|লাল|কালো|সাদা|নীল|সাইজ|উপযুক্ত|বাচ্চা|মহিলা|পুরুষ/i.test(searchQuery);

      if (standardMatches.length === 0 || isNatural) {
        setIsAiSearching(true);
        try {
          const productList = products.map(p => ({
            id: p.id,
            name: p.name,
            price: p.price,
            category: p.category,
            brand: p.brand || "",
            description: p.description || ""
          }));

          const response = await fetch("/api/ai-search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              query: searchQuery,
              products: productList
            })
          });
          const data = await response.json();
          if (data.success && Array.isArray(data.matchingIds)) {
            setAiSearchProductIds(data.matchingIds);
          } else {
            setAiSearchProductIds(null);
          }
        } catch (err) {
          console.warn("AI Natural Search Error:", err);
          setAiSearchProductIds(null);
        } finally {
          setIsAiSearching(false);
        }
      } else {
        setAiSearchProductIds(null);
      }
    };

    const delayDebounceFn = setTimeout(() => {
      runAiNaturalSearch();
    }, 800);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, products, siteConfig?.isAiEnabled]);

  // SEO: Dynamic URL, Meta Tags, Open Graph, Schema.org
  // Page titles, descriptions, canonical links and structured data: one source of truth (src/seo/seo.ts).
  useEffect(() => {
    const path = typeof window !== "undefined" ? window.location.pathname : "/";
    if (/^\/dashboard(\/|$)/i.test(path)) return;
    if (isCheckoutOpen) {
      applySeo(buildPrivateSeo("Checkout"));
    } else if (selectedProduct && isProductDetailsOpen) {
      applySeo(buildProductSeo(selectedProduct));
    } else if (selectedCategory && selectedCategory.toLowerCase() !== "all") {
      applySeo(buildCategorySeo(selectedCategory, selectedSubcategory, products));
    } else {
      applySeo(buildHomeSeo(products));
    }
  }, [selectedProduct, isProductDetailsOpen, isCheckoutOpen, selectedCategory, selectedSubcategory, products]);
  useEffect(() => {
    // Process redirect result for mobile OAuth (Google / Facebook)
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          setIsAuthModalOpen(false);
          toast.success("সফলভাবে লগইন হয়েছে।");
        }
      })
      .catch((err) => {
        if (err?.code && err.code !== "auth/null-user") {
          console.warn("OAuth redirect error:", err);
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const isVerified = localStorage.getItem(`admin_verified_${currentUser.uid}`) === "true" ||
                           sessionStorage.getItem(`admin_verified_${currentUser.uid}`) === "true";
        if (isVerified) {
          setIsAdminVerified(true);
        }
        requestPushPermission(currentUser.uid);
      }
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);
  // Profile and Admin Sync logic
  useEffect(() => {
    if (!user || isQuotaExceeded) {
      if (!user) {
        setUserProfile(null);
        setIsAdminVerified(false);
      }
      return;
    }
    let isMounted = true;
    let unsubProfile: (() => void) | undefined;
    const syncProfile = async () => {
      if (!user?.uid || !isMounted) return;
      try {
        // Admin check and sync
        const userEmail = (user.email || "").toLowerCase().trim();
        const cleanEmail = userEmail.endsWith("@mobile.user") ? userEmail.replace("@mobile.user", "") : userEmail;
        const isMaster = masterEmails.includes(userEmail) || masterEmails.includes(cleanEmail);
        
        // If not found by UID yet, try to find by email and sync
        if (!myAdminDoc && userEmail && isMounted) {
          try {
            const emailDocRef = doc(db, "admins", userEmail);
            const emailDocSnap = await getDoc(emailDocRef);
            if (emailDocSnap.exists()) {
              const adminData = emailDocSnap.data();
              const adminRef = doc(db, "admins", user.uid);
              await setDoc(adminRef, {
                ...adminData,
                syncedFrom: userEmail,
                syncedAt: serverTimestamp(),
              }, { merge: true });
              // The onSnapshot(doc(db, "admins", user.uid)) will update myAdminDoc automatically
            }
          } catch (err) {
            console.warn("Failed to check email-based admin doc:", err);
          }
        }
        // We already have myAdminDoc syncing in another useEffect
        // We just need to make sure a document exists for them if they are an admin
        if ((isMaster || myAdminDoc) && isMounted) {
          const sessionVerified = localStorage.getItem(`admin_verified_${user.uid}`) === "true" ||
                                  sessionStorage.getItem(`admin_verified_${user.uid}`) === "true";
          if (sessionVerified) setIsAdminVerified(true);
          if (isMasterAdmin && !myAdminDoc) {
            const adminRef = doc(db, "admins", user.uid);
            await setDoc(adminRef, {
              email: userEmail,
              role: "owner", // Give owner role to master
              syncedAt: serverTimestamp(),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }, { merge: true }).catch(err => {
              if (isMounted) handleFirestoreError(err, OperationType.WRITE, `admins/${user.uid}`);
            });
          }
        }
        if (!isMounted) return;
        // Profile Sync
        const userRef = doc(db, "users", user.uid);
        const userSnap = await getDoc(userRef).catch(err => {
          if (isMounted) handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
          return null;
        });
        if (!isMounted) return;
        if (userSnap && !userSnap.exists()) {
          const newProfile = {
            uid: user.uid,
            email: user.email,
            displayName: user.displayName,
            photoURL: user.photoURL,
            balance: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile).catch(err => {
            if (isMounted) handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
          });
          if (isMounted) setUserProfile(newProfile as any);
        } else if (userSnap?.exists() && !userSnap.data().photoURL && user.photoURL) {
          await updateDoc(userRef, { photoURL: user.photoURL, updatedAt: serverTimestamp() }).catch(() => {});
        }
        if (!isMounted) return;
        unsubProfile = onSnapshot(userRef, (snapshot) => {
          if (isMounted && snapshot.exists()) setUserProfile(snapshot.data());
        }, (err) => {
           if (!isMounted) return;
           if (err.code !== "permission-denied") {
             handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
             console.warn("Profile sync listener error:", err.message);
           }
        });
      } catch (err: any) {
        if (!isMounted) return;
        if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") {
          setIsQuotaExceeded(true);
        }
        console.error("Profile sync error:", err);
      }
    };
    syncProfile();
    return () => {
      isMounted = false;
      unsubProfile?.();
    };
  }, [user, masterEmails, isQuotaExceeded, myAdminDoc]);
  // Transactions listener
  useEffect(() => {
    if (!user || isQuotaExceeded) {
      if (!user) setTransactions([]);
      return;
    }
    let isMounted = true;
    const unsubTx = onSnapshot(
      query(
        collection(db, "transactions"),
        where("userId", "==", user.uid),
      ),
      (snapshot) => {
        if (!isMounted) return;
        const txs = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }));
        setTransactions(
          txs.sort(
            (a: any, b: any) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime(),
          ),
        );
      },
      (err) => {
         if (!isMounted) return;
         if (err.code !== "permission-denied") {
            handleFirestoreError(err, OperationType.GET, "transactions");
         }
      }
    );
    return () => {
      isMounted = false;
      unsubTx();
    };
  }, [user, isQuotaExceeded]);
  // Test Firestore Connection on Boot (Deferred for guest visitors to avoid blocking initial render)
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        await getDocFromServer(doc(db, "test", "connection"));
      } catch (error: any) {
        if (error.message?.includes("Quota exceeded") || error.message?.includes("quota") || error.message === "QUOTA_EXCEEDED") {
          setIsQuotaExceeded(true);
        }
      }
    }, 4000);
    return () => clearTimeout(timer);
  }, []);
  // Real-time synchronization for campaigns
  useEffect(() => {
    if (isQuotaExceeded) return;
    
    if (!isAdmin && !isMasterAdmin) {
      // A campaign link (e.g. from an ad) needs the campaign straight away; everyone else can wait.
      const isCampaignLink =
        window.location.pathname.startsWith("/campaign/") || new URLSearchParams(window.location.search).has("campaign");
      // Already in the page (server put it there for campaign links)
      if (Array.isArray((window as any).__INITIAL_CAMPAIGNS__)) return;
      let cancelled = false;
      const fromFirestore = () =>
        getDocs(collection(db, "campaigns")).then(snapshot => {
          if (cancelled) return;
          const data = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Campaign);
          setCampaigns(data);
        }).catch(err => {
          handleFirestoreError(err, OperationType.GET, "campaigns");
        });
      const timer = setTimeout(() => {
        // The site's own server answers in a fraction of the time a Firestore connection takes
        fetch("/api/campaigns", { headers: { Accept: "application/json" } })
          .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`campaigns ${r.status}`))))
          .then((data) => {
            if (cancelled) return;
            if (!Array.isArray(data)) throw new Error("campaigns: bad answer");
            setCampaigns(data as Campaign[]);
          })
          .catch(() => { if (!cancelled) fromFirestore(); });
      }, isCampaignLink ? 0 : 2500);
      return () => { cancelled = true; clearTimeout(timer); };
    }
    const unsubCampaigns = onSnapshot(collection(db, "campaigns"), (snapshot) => {
      const data = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Campaign);
      setCampaigns(data);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, "campaigns");
      console.warn("Campaigns sync error:", err);
    });
    return () => unsubCampaigns();
  }, [isQuotaExceeded, isAdmin, isMasterAdmin]);
  const [isLoading, setIsLoading] = useState(() => {
    try {
      if (typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_PRODUCTS__) && (window as any).__INITIAL_PRODUCTS__.length > 0) {
        return false;
      }
      const cached = safeGetLocalStorage(STORAGE_KEYS.PRODUCTS);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return false;
        }
      }
      return true;
    } catch {
      return true;
    }
  });

  // Load Data from Firestore with quota-friendly synchronization
  useEffect(() => {
    if (isQuotaExceeded) return;
    
    // Always purge legacy cross-project cache keys
    purgeLegacyCaches();
    
    const urlParams = new URLSearchParams(window.location.search);
    const path = window.location.pathname;
    let categorySlug = urlParams.get('category') || urlParams.get('cat');
    let subcategorySlug = urlParams.get('subcategory') || urlParams.get('sub');
    if (!categorySlug && path.startsWith('/category/')) {
      const parts = path.replace(/^\/category\//, '').split('/');
      categorySlug = parts[0] || '';
      if (parts[1]) subcategorySlug = parts[1];
    } else if (!categorySlug && path.startsWith('/c/')) {
      const parts = path.replace(/^\/c\//, '').split('/');
      categorySlug = parts[0] || '';
      if (parts[1]) subcategorySlug = parts[1];
    }

    const isAdminUser = (isMasterAdmin || isAdmin) && !!user;
    const targetProdId = getProductIdFromUrl();

    // 1. Initial Load Categories & Banners from LocalStorage for instant zero-latency paint
    const cachedCats = safeGetLocalStorage(STORAGE_KEYS.CATEGORIES);
    if (cachedCats) {
      try {
        const parsedCats = JSON.parse(cachedCats);
        if (Array.isArray(parsedCats) && parsedCats.length > 0) {
          setCategories(parsedCats);
          if (categorySlug) {
            const matched = findCategoryBySlug(parsedCats, categorySlug);
            if (matched) {
              setSelectedCategory(matched.name);
              if (subcategorySlug) {
                const matchedSub = findSubcategoryFromProductsOrCategory(matched, subcategorySlug, products);
                if (matchedSub) setSelectedSubcategory(matchedSub);
              }
            }
          }
        }
      } catch(e) {}
    }

    const initialWindowBanners = typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_BANNERS__)
      ? (window as any).__INITIAL_BANNERS__
      : null;
    const cachedBanners = safeGetLocalStorage(STORAGE_KEYS.BANNERS);

    if (initialWindowBanners && initialWindowBanners.length > 0) {
      const sortedInitial = sortBannersByOrder(initialWindowBanners);
      setActiveBanners(sortedInitial);
      setIsBannersResolved(true);
      safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(sortedInitial));
    } else if (cachedBanners) {
      try {
        const parsedBanners = JSON.parse(cachedBanners);
        if (Array.isArray(parsedBanners) && parsedBanners.length > 0) {
          setActiveBanners(sortBannersByOrder(parsedBanners));
          setIsBannersResolved(true);
        }
      } catch(e) {}
    }

    const fetchFreshBanners = () => {
      fetch("/api/banners", { cache: "no-store" })
        .then(res => res.ok ? res.json() : Promise.reject())
        .then(apiBanners => {
          if (Array.isArray(apiBanners)) {
            const sorted = sortBannersByOrder(apiBanners);
            setActiveBanners(sorted);
            setIsBannersResolved(true);
            safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(sorted));
          } else {
            throw new Error("Invalid banners response");
          }
        })
        .catch(() => {
          getDocs(collection(db, "banners")).then(snap => {
            const data = sortBannersByOrder(snap.docs.map((d) => ({ ...d.data(), id: d.id })));
            setActiveBanners(data);
            setIsBannersResolved(true);
            safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(data));
          }).catch(err => {
            console.warn("Banners fetch error:", err);
            setIsBannersResolved(true);
          });
        });
    };

    const fetchFreshCats = () => {
      getDocs(collection(db, "categories")).then(snap => {
        const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Category);
        // An empty answer usually means "offline / not reached yet" - keep the cached categories instead of
        // wiping the whole category bar.
        if (data.length === 0 && snap.metadata.fromCache) return;
        setCategories(data);
        if (categorySlug) {
          const matched = findCategoryBySlug(data, categorySlug);
          if (matched) {
            setSelectedCategory(matched.name);
            if (subcategorySlug) {
              const matchedSub = findSubcategoryFromProductsOrCategory(matched, subcategorySlug, products);
              if (matchedSub) setSelectedSubcategory(matchedSub);
            }
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.CATEGORIES, JSON.stringify(data));
      }).catch(err => console.warn("Categories fetch error:", err));
    };

    // Always fetch latest banners immediately so stale caches never linger
    fetchFreshBanners();

    if (isAdminUser || !cachedCats) {
      fetchFreshCats();
    } else {
      setTimeout(fetchFreshCats, 2000);
    }

    // 2. Public Users: Instant Cache Load + Intelligent SWR Fetch
    if (!isAdminUser) {
      const cachedProducts = safeGetLocalStorage(STORAGE_KEYS.PRODUCTS);
      const lastFetch = safeGetLocalStorage(STORAGE_KEYS.PRODUCTS_LAST_FETCH);
      const now = Date.now();
      
      let hasValidCached = false;
      if (cachedProducts) {
        try {
          const parsed = JSON.parse(cachedProducts);
          if (Array.isArray(parsed) && parsed.length > 0) {
            hasValidCached = true;
            setProducts(parsed);
            if (targetProdId) {
               const prod = findProductBySlugOrId(parsed, targetProdId);
               if (prod && !prod.deleted && prod.isPublished !== false) {
                 setSelectedProduct(prod);
                 setModalDisplayImage(prod.image);
                 setIsProductDetailsOpen(true);
               }
            }
            setIsLoading(false);
          }
        } catch(e) {}
      } else if (typeof window !== 'undefined' && Array.isArray((window as any).__INITIAL_PRODUCTS__) && (window as any).__INITIAL_PRODUCTS__.length > 0) {
        const initialProds = (window as any).__INITIAL_PRODUCTS__;
        hasValidCached = true;
        setProducts(initialProds);
        saveProductsToCache(initialProds);
        if (targetProdId) {
          const prod = findProductBySlugOrId(initialProds, targetProdId);
          if (prod && !prod.deleted && prod.isPublished !== false) {
            setSelectedProduct(prod);
            setModalDisplayImage(prod.image);
            setIsProductDetailsOpen(true);
          }
        }
        setIsLoading(false);
      }

      // If no valid cache or older than 5 minutes, fetch fresh catalog
      if (!hasValidCached || !lastFetch || now - parseInt(lastFetch) > 300000) {
        fetch("/api/products")
          .then((res) => {
            if (!res.ok) throw new Error("HTTP error " + res.status);
            return res.json();
          })
          .then((prodData) => {
            if (Array.isArray(prodData) && prodData.length > 0) {
              setProducts(prodData);
              saveProductsToCache(prodData, siteConfig?.productsUpdatedAt);
              if (targetProdId) {
                 const prod = findProductBySlugOrId(prodData, targetProdId);
                 if (prod && !prod.deleted && prod.isPublished !== false) {
                   setSelectedProduct(prod);
                   setModalDisplayImage(prod.image);
                   setIsProductDetailsOpen(true);
                 }
              }
              setIsLoading(false);
            } else {
              throw new Error("Empty products array from /api/products");
            }
          })
          .catch((err) => {
            console.warn("API products fetch failed, falling back to Firestore SDK:", err);
            getDocs(collection(db, "products")).then(snapshot => {
              const prodData = snapshot.docs
                .map((d) => ({ ...d.data(), id: d.id }) as Product)
                .filter((p) => !p.deleted);
              if (prodData.length > 0) {
                setProducts(prodData);
                saveProductsToCache(prodData, siteConfig?.productsUpdatedAt);
                if (targetProdId) {
                   const prod = findProductBySlugOrId(prodData, targetProdId);
                   if (prod && !prod.deleted && prod.isPublished !== false) {
                     setSelectedProduct(prod);
                     setModalDisplayImage(prod.image);
                     setIsProductDetailsOpen(true);
                   }
                }
              }
              setIsLoading(false);
            }).catch(fsErr => {
              if (!hasValidCached) {
                handleFirestoreError(fsErr, OperationType.GET, "products");
              }
              setIsLoading(false);
            });
          });
      }
      return;
    }

    // 3. Admin Users: Real-Time Snapshot Listeners
    const unsubCategories = onSnapshot(collection(db, "categories"), (snap) => {
      const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as Category);
      setCategories(data);
      safeSetLocalStorage(STORAGE_KEYS.CATEGORIES, JSON.stringify(data));
    }, (err) => console.warn("Categories sync error:", err));

    const unsubBanners = onSnapshot(collection(db, "banners"), (snap) => {
      const data = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
      setActiveBanners(data);
      safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(data));
    }, (err) => console.warn("Banners sync error:", err));

    const unsubExpenses = (isMasterAdmin && user) ? onSnapshot(collection(db, "expenses"), (snap) => {
      const exp = snap.docs.map(d => ({ ...d.data(), id: d.id }) as Expense);
      setExpenses(exp);
    }, (err) => {
      if (err.code !== "permission-denied") {
        console.warn("Expenses sync error:", err);
      }
    }) : () => {};

    const unsubAdmins = ((isMasterAdmin || isAdmin) && user) ? onSnapshot(collection(db, "admins"), (snap) => {
      const admins = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as AdminUser);
      setAdminList(admins);
      safeSetLocalStorage(STORAGE_KEYS.ADMINS, JSON.stringify(admins));
      
      if (user) {
        const snapshotAccess = resolveAdminAccess({
          user,
          myAdminDoc,
          adminList: admins,
          masterEmails,
        });
        const found = findMatchingAdminRecord(admins, user);

        if (found || snapshotAccess.isMasterAdmin || snapshotAccess.isAdmin) {
          setAdminViewMode(snapshotAccess.adminViewMode);

          const sessionVerified = localStorage.getItem(`admin_verified_${user.uid}`) === "true" ||
                                  sessionStorage.getItem(`admin_verified_${user.uid}`) === "true";
          if (sessionVerified) {
            setIsAdminVerified(true);
          } else if (found?.password) {
            // Handled by password verification modal
          } else {
            setIsAdminVerified(true);
          }
        } else {
          setIsAdminVerified(false);
        }
      }
    }, (err) => {
      if (err.code === "permission-denied") {
        console.warn("Admins list permission denied - this is expected for non-admins");
      } else {
        handleFirestoreError(err, OperationType.GET, "admins");
      }
    }) : () => {};

    // Products listener for Admins
    const unsubProducts = ((isMasterAdmin || isAdmin) && user) ? onSnapshot(
      collection(db, "products"),
      (snapshot) => {
        const prodData = snapshot.docs
          .map((d) => ({ ...d.data(), id: d.id }) as Product)
          .filter((p) => !p.deleted);
        if (prodData.length > 0) {
          setProducts(prodData);
          saveProductsToCache(prodData, siteConfig?.productsUpdatedAt);
        }
        if (targetProdId) {
           const prod = findProductBySlugOrId(prodData, targetProdId);
           if (prod && !prod.deleted) {
             setSelectedProduct(prod);
             setModalDisplayImage(prod.image);
             setIsProductDetailsOpen(true);
           }
        }
        setIsLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, "products");
        setIsLoading(false);
      }
    ) : () => {};

    return () => {
      unsubCategories();
      unsubBanners();
      unsubExpenses();
      if (typeof unsubAdmins === 'function') unsubAdmins();
      if (typeof unsubProducts === 'function') unsubProducts();
    };
  }, [user, masterEmails, isQuotaExceeded, isMasterAdmin, isAdmin]);

  // Listen for product details close to clean up review listener
  useEffect(() => {
    if (!isProductDetailsOpen && reviewUnsub) {
      reviewUnsub();
      setReviewUnsub(null);
    }
  }, [isProductDetailsOpen]);

  // Reactive Synchronize products cache when database updates occur (Single-doc Version Pointer)
  useEffect(() => {
    if (!siteConfig || !siteConfig.productsUpdatedAt) return;
    const localUpdatedAt = safeGetLocalStorage(STORAGE_KEYS.PRODUCTS_UPDATED_AT);
    if (!localUpdatedAt || localUpdatedAt !== siteConfig.productsUpdatedAt || products.length === 0) {
      console.log("Products cache updated on server, synchronizing...", siteConfig.productsUpdatedAt);
      fetch("/api/products")
        .then((res) => {
          if (!res.ok) throw new Error("HTTP error " + res.status);
          return res.json();
        })
        .then((prodData) => {
          if (Array.isArray(prodData) && prodData.length > 0) {
            setProducts(prodData);
            saveProductsToCache(prodData, siteConfig.productsUpdatedAt);
          }
        })
        .catch((err) => {
          console.warn("Cache refresh API fetch failed, falling back to Firestore SDK:", err);
          getDocs(collection(db, "products")).then(snapshot => {
            const prodData = snapshot.docs
              .map((d) => ({ ...d.data(), id: d.id }) as Product)
              .filter((p) => !p.deleted);
            if (prodData.length > 0) {
              setProducts(prodData);
              saveProductsToCache(prodData, siteConfig.productsUpdatedAt);
            }
          }).catch(fsErr => console.warn("Cache refresh fallback products fetch error:", fsErr));
        });
    }
  }, [siteConfig?.productsUpdatedAt]);
  // Synchronize URL and History when React State changes (User actions)
  useEffect(() => {
    if (products.length === 0) return;
    // The admin panel owns the address bar while it is open (/dashboard/...).
    if (isAdminOpen || dashboardBootRef.current) return;
    const path = window.location.pathname;
    const isCheckoutParam = new URLSearchParams(window.location.search).get("checkout") === "true";
    
    // Don't override the /order-success URL while receipt is showing
    if (completedOrderReceipt) {
      if (path !== "/order-success") {
        window.history.pushState({ orderSuccess: true }, "", "/order-success");
      }
      return;
    }
    
    if (isCheckoutOpen) {
      if (!isCheckoutParam) {
        window.history.pushState({ checkout: true }, "", "/?checkout=true");
      }
    } else if (isProductDetailsOpen && selectedProduct) {
      const targetPath = getProductPath(selectedProduct);
      if (path !== targetPath || isCheckoutParam || window.location.search.includes('p=')) {
        window.history.pushState({ p: selectedProduct.id }, "", targetPath);
      }
    } else if (activeCampaign?.slug && (!selectedCategory || selectedCategory === "all" || selectedCategory === "All")) {
      // An open campaign keeps its own address, so the link can be shared, refreshed and used with Back.
      const targetPath = `/campaign/${encodeURIComponent(activeCampaign.slug)}`;
      if (path !== targetPath || window.location.search.includes("campaign=")) {
        window.history.pushState({ campaign: activeCampaign.slug }, "", targetPath);
      }
    } else if (selectedCategory && selectedCategory !== "all" && selectedCategory !== "All") {
      const targetPath = getCategoryPath(selectedCategory, selectedSubcategory);
      if (path !== targetPath || isCheckoutParam || window.location.search.includes('category=') || window.location.search.includes('subcategory=')) {
        window.history.pushState({ category: selectedCategory, subcategory: selectedSubcategory }, "", targetPath);
      }
    } else {
      // A category link whose category is not known yet (category list still loading): keep the
      // address as it is. Changing it to "/" and back made the page jump home and then to the
      // category, and added extra Back steps.
      if (categories.length === 0 && getCategorySlugsFromLocation(path, window.location.search)) return;
      // Same for a campaign link while campaigns are still loading.
      if (!activeCampaign && campaigns.length === 0 && (path.startsWith("/campaign/") || window.location.search.includes("campaign="))) return;
      // A policy page (/about, /refund-policy ...) keeps its own address
      if (policyFromPath(path)) return;
      // User is on Home page
      if (path !== "/" || window.location.search.length > 0) {
        window.history.pushState({}, "", "/");
      }
    }
  }, [isProductDetailsOpen, selectedProduct, isCheckoutOpen, selectedCategory, selectedSubcategory, products.length, completedOrderReceipt, isAdminOpen, categories.length, activeCampaign, campaigns.length]);

  // Handle browser Back / Forward buttons smoothly
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname;
      const urlParams = new URLSearchParams(window.location.search);
      const isCheckout = urlParams.get("checkout") === "true";
      const productId = getProductIdFromUrl();
      let categoryParam = urlParams.get("category") || urlParams.get("cat");
      let subcategoryParam = urlParams.get("subcategory") || urlParams.get("sub");
      if (!categoryParam && path.startsWith("/category/")) {
        const parts = path.replace(/^\/category\//, "").split("/");
        categoryParam = parts[0] || "";
        if (parts[1]) subcategoryParam = parts[1];
      } else if (!categoryParam && path.startsWith("/c/")) {
        const parts = path.replace(/^\/c\//, "").split("/");
        categoryParam = parts[0] || "";
        if (parts[1]) subcategoryParam = parts[1];
      }

      let campaignSlug = urlParams.get("campaign");
      if (!campaignSlug && path.startsWith("/campaign/")) {
        const parts = path.replace(/^\/campaign\//, "").split("/");
        campaignSlug = parts[0] || "";
      }
      if (campaignSlug && campaigns.length > 0) {
        const found = campaigns.find((c) => (c.slug === campaignSlug || c.id === campaignSlug) && c.isActive);
        if (found) {
          setActiveCampaign(found);
          setSelectedCategory("all");
          setSelectedSubcategory("all");
          setSearchInput("");
        }
      } else if (!campaignSlug && activeCampaign && !path.startsWith("/campaign/")) {
        setActiveCampaign(null);
      }

      if (path === "/order-success") {
        // Stay on order-success — receipt modal handles display
        return;
      } else if (completedOrderReceipt && path !== "/order-success") {
        // User navigated away from /order-success — dismiss receipt
        setCompletedOrderReceipt(null);
      }

      if (isCheckout) {
        setIsCheckoutOpen(true);
        setIsProductDetailsOpen(false);
      } else if (productId && products.length > 0) {
        const prod = findProductBySlugOrId(products, productId);
        if (prod) {
          setSelectedProduct(prod);
          setModalDisplayImage(prod.image);
          setIsProductDetailsOpen(true);
          setIsCheckoutOpen(false);
        }
      } else if (categoryParam && categories.length > 0) {
        const matchedCat = findCategoryBySlug(categories, categoryParam);
        if (matchedCat) {
          setSelectedCategory(matchedCat.name);
          if (subcategoryParam) {
            const matchedSub = findSubcategoryFromProductsOrCategory(matchedCat, subcategoryParam, products);
            setSelectedSubcategory(matchedSub || "all");
          } else {
            setSelectedSubcategory("all");
          }
          setIsProductDetailsOpen(false);
          setIsCheckoutOpen(false);
        }
      } else {
        setIsProductDetailsOpen(false);
        setIsCheckoutOpen(false);
        if (path === "/" && (selectedCategory !== "all" || selectedSubcategory !== "all")) {
          setSelectedCategory("all");
          setSelectedSubcategory("all");
        }
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [products, categories, selectedCategory, selectedSubcategory, completedOrderReceipt]);
  const [adminTab, setAdminTab] = useState<
    "analytics" | "orders" | "products" | "categories" | "settings" | "refunds" | "users" | "support" | "campaigns" | "incomplete_orders" | "bulk_sms" | "coupons" | "profit_analysis"
  >("analytics");

  // ---- /dashboard link: the admin panel has its own address, so a refresh keeps you on it ----
  // /dashboard/orders, /dashboard/pre-orders, /dashboard/incomplete-orders, /dashboard/products ...
  const dashboardBootRef = useRef<boolean>(isDashboardPath(window.location.pathname));
  const isAdminRef = useRef(false);
  const isMasterAdminRef = useRef(false);
  useEffect(() => {
    isAdminRef.current = isAdmin;
    isMasterAdminRef.current = isMasterAdmin;
  }, [isAdmin, isMasterAdmin]);

  const openDashboardFromUrl = (pathname: string) => {
    const fromUrl = dashboardTabFromPath(pathname);
    if (isMasterAdminRef.current) {
      setAdminTab((fromUrl?.tab || "analytics") as any);
      setShowOnlyPreOrders(Boolean(fromUrl?.preOrders));
    } else {
      setAdminTab("support");
    }
    setIsAdminOpen(true);
  };

  // On first load of /dashboard: wait for sign-in and admin access, then open the panel.
  useEffect(() => {
    if (!dashboardBootRef.current || !authReady) return;
    if (!user) {
      dashboardBootRef.current = false;
      window.history.replaceState({}, "", "/");
      setIsAuthModalOpen(true);
      return;
    }
    if (isAdmin) {
      dashboardBootRef.current = false;
      openDashboardFromUrl(window.location.pathname);
      return;
    }
    // Admin access loads a moment after sign-in; give it time before giving up.
    const timer = window.setTimeout(() => {
      if (!dashboardBootRef.current || isAdminRef.current) return;
      dashboardBootRef.current = false;
      window.history.replaceState({}, "", "/");
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [authReady, user, isAdmin, isMasterAdmin]);

  // Keep the address bar in step with the panel and its tab.
  useEffect(() => {
    const path = window.location.pathname;
    if (isAdminOpen) {
      const target = dashboardPathForTab(adminTab, showOnlyPreOrders);
      if (path !== target) {
        if (isDashboardPath(path)) window.history.replaceState({ dashboard: true }, "", target);
        else window.history.pushState({ dashboard: true }, "", target);
      }
    } else if (isDashboardPath(path) && !dashboardBootRef.current) {
      window.history.replaceState({}, "", "/");
    }
  }, [isAdminOpen, adminTab, showOnlyPreOrders]);

  // Browser back / forward into or out of /dashboard.
  useEffect(() => {
    const onPop = () => {
      const path = window.location.pathname;
      if (isDashboardPath(path)) {
        if (isAdminRef.current) openDashboardFromUrl(path);
      } else {
        setIsAdminOpen(false);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    // Only hydrate previously saved courier reports from server cache (cacheOnly: true).
    // Never trigger automatic live Steadfast API checks; live checks happen only when the admin clicks Check/Refresh.
    if (!isAdminOpen || !isAdminVerified) return;
    if (adminTab !== "orders" && adminTab !== "incomplete_orders") return;

    const candidateSource =
      adminTab === "orders"
        ? filteredOrders.slice(0, adminOrdersLimit)
        : incompleteOrders.slice(0, 30);

    const pendingPhones = selectAutoCheckCandidatePhones(
      candidateSource,
      courierReportsRef.current,
      autoCheckedCourierPhonesRef.current,
      25,
    );
    if (pendingPhones.length === 0) return;

    let isCancelled = false;

    const loadSavedCourierCacheOnly = async () => {
      try {
        const headers = await getAdminAuthHeaders(false);
        const batchRes = await axios.post(
          "/api/courier/steadfast/fraud/batch",
          { phones: pendingPhones, cacheOnly: true },
          { headers },
        );
        const rawResults = batchRes.data?.results;
        const updates: Record<string, CourierFraudReport> = {};
        if (rawResults && typeof rawResults === "object") {
          for (const [phoneKey, val] of Object.entries(rawResults)) {
            const parsed = parseClientCourierFraudReport({ success: true, data: val });
            if (parsed) {
              updates[phoneKey] = parsed;
            }
          }
        }
        pendingPhones.forEach((p) => autoCheckedCourierPhonesRef.current.add(p));
        if (!isCancelled && Object.keys(updates).length > 0) {
          setCourierReports((prev) => ({ ...prev, ...updates }));
        }
      } catch (err) {
        console.warn("Saved courier cache hydration skipped:", err);
      }
    };

    loadSavedCourierCacheOnly();
    return () => {
      isCancelled = true;
    };
  }, [isAdminOpen, isAdminVerified, adminTab, filteredOrders, incompleteOrders, adminOrdersLimit]);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(
    null,
  );
  const [editingCampaign, setEditingCampaign] = useState<Partial<Campaign> | null>(null);
  // Landing Page Editor State
  const [landingEditorProduct, setLandingEditorProduct] = useState<any | null>(null);
  const [landingEditorConfig, setLandingEditorConfig] = useState<any>({
    headline: "",
    subheadline: "",
    badgeText: "",
    extraImages: [] as string[],
    features: [
      { icon: "zap", title: "প্রিমিয়াম কোয়ালিটি", desc: "আমরা সরাসরি কারখানা থেকে সেরা মান নিশ্চিত করে কাস্টমারকে প্রোডাক্টটি সরবরাহ করে থাকি।" },
      { icon: "thumbsup", title: "সহজ ব্যবহার উপযোগিতা", desc: "যেকোনো বয়সের মানুষের জন্য অত্যন্ত আরামদায়ক ও সহজ ডিজাইন নিশ্চিত করা হয়েছে।" },
      { icon: "truck", title: "দ্রুত ডেলিভারি সুবিধা", desc: "অর্ডার করার ২৪ থেকে ৭২ ঘণ্টাএ° মধ্যে আমরা সরাসরি কাস্টমারের কাছে হোম ডেলিভারি দিয়ে থাকি।" },
      { icon: "shield", title: "নিশ্চিন্তে ক্যাশ অন ডেলিভারি", desc: "প্রোডাক্ট হাতে পেয়ে কোয়ালিটি চেক করে সম্পূর্ণ সন্তুষ্ট হয়ে তারপরে মূল্য পরিশোধ করার সুবিধা।" },
    ],
    bodyText: "",
    videoUrls: [],
    showTrustBadges: true,
  });
  const [isSavingLandingConfig, setIsSavingLandingConfig] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [landingPreviewTab, setLandingPreviewTab] = useState<'mobile'|'desktop'>('mobile');
  const [productFormErrors, setProductFormErrors] = useState<
    Record<string, boolean>
  >({});
  const [editingCategory, setEditingCategory] =
    useState<Partial<Category> | null>(null);
  const [editingBanner, setEditingBanner] = useState<any | null>(null);
  const [editingAdmin, setEditingAdmin] = useState<AdminUser | null>(null);
  const [userList, setUserList] = useState<any[]>([]);
  const [isUsersLoading, setIsUsersLoading] = useState(false);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminRole, setNewAdminRole] = useState<"admin" | "moderator">(
    "moderator",
  );
  const [newBanner, setNewBanner] = useState({
    title: "",
    subtitle: "",
    image: "",
    color: "bg-primary",
    objectPosition: "50% 50%",
    linkedProductId: "",
    titleFont: "font-ador",
    titleWeight: "black",
    titleSize: "text-2xl md:text-4xl",
    subtitleFont: "font-ador",
    subtitleWeight: "bold",
    subtitleSize: "text-sm md:text-base",
    type: "hero" as "hero" | "secondary",
  });
  // Consolidated Orders listener (for Admin or User)
  useEffect(() => {
    if (isProductDetailsOpen || isCheckoutOpen || isOrderSuccess) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [isProductDetailsOpen, isCheckoutOpen, isOrderSuccess]);
  useEffect(() => {
    if (isQuotaExceeded) return;
    const chatId = user?.uid || sessionId;
    const chatRef = doc(db, "support_chats", chatId);
    const unsub = onSnapshot(
      chatRef,
      (doc) => {
        if (doc.exists()) {
          setChatMessages(doc.data().messages || []);
        }
      },
      (err) => {
        const isQuota = err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED";
        if (isQuota) {
          setIsQuotaExceeded(true);
        }
        if (err.code !== "permission-denied" && !isQuota) {
          console.error("Personal chat listener error:", err);
        }
      }
    );
    return () => unsub();
  }, [user, sessionId, isQuotaExceeded]);
  useEffect(() => {
      if (isChatOpen) {
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
        const chatId = user?.uid || sessionId;
        const chatRef = doc(db, "support_chats", chatId);
        
        // Mark as read without causing infinite loop
        if (chatMessages.length > 0) {
          getDoc(chatRef).then(snap => {
            if (snap.exists() && snap.data().unreadByUser) {
              updateDoc(chatRef, { unreadByUser: false }).catch(() => {});
            }
          }).catch(() => {});
        }
      }
  }, [chatMessages.length, isChatOpen, user, sessionId]);
  useEffect(() => {
    if (selectedChat) {
      adminChatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [selectedChat?.messages]);
  useEffect(() => {
    if (selectedChat && supportChats.length > 0) {
      const freshChat = supportChats.find((c) => c.id === selectedChat.id);
      // Optimize: only update if message count changed, much faster than JSON.stringify
      if (freshChat && freshChat.messages?.length !== selectedChat.messages?.length) {
        setSelectedChat(freshChat);
      }
    }
  }, [supportChats, selectedChat]);
  const isInitialSupportLoad = useRef(true);
  useEffect(() => {
    if (isAdminVerified && !isQuotaExceeded) {
      const q = query(
        collection(db, "support_chats"),
        orderBy("lastMessageAt", "desc"),
        limit(50) // Limit to recent 50 chats for better performance
      );
      const unsub = onSnapshot(
        q,
        (snapshot) => {
          const chatsData = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
          setSupportChats(chatsData);
          
          if (!isInitialSupportLoad.current && snapshot.docChanges().length > 0) {
            snapshot.docChanges().forEach((change) => {
              if (change.type === "added" || change.type === "modified") {
                const chatDoc = change.doc.data() as any;
                if (chatDoc.unreadByAdmin) {
                  const messages = chatDoc.messages || [];
                  const lastMessage = messages[messages.length - 1];
                  if (lastMessage && !lastMessage.isAdmin) {
                    playNotifSound();
                    toast.success(`সাপোর্টে নতুন মেসেজ: "${chatDoc.lastMessage || '...'}"`, {
                      icon: "💬",
                      duration: 6000,
                      position: "top-right"
                    });
                  }
                }
              }
            });
          }
          isInitialSupportLoad.current = false;
        },
        (err) => {
          const isQuota = err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED";
          if (isQuota) {
            setIsQuotaExceeded(true);
          }
          if (err.code === "permission-denied") {
            console.warn("Admin chat listener: Access denied. Ensure you are in the admins collection.");
          } else if (!isQuota) {
            console.error("Support chats listener error:", err);
          }
        }
      );
      return () => unsub();
    }
  }, [isAdminVerified, isQuotaExceeded]);
  useEffect(() => {
    if (!user || isQuotaExceeded) {
      setOrderHistory([]);
      return;
    }
    // Role-based query
    let q;
    if (isAdmin) {
      q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(adminOrdersLimit + 150));
    } else {
      q = query(
        collection(db, "orders"),
        where("userId", "==", user.uid),
        orderBy("createdAt", "desc")
      );
    }
    const unsubOrders = onSnapshot(
      q, 
      (snapshot) => {
        const orders = snapshot.docs.map((d) => {
          let orderDate = (d.data() as any).date;
          if (!orderDate) {
            const createdAt = (d.data() as any).createdAt;
            if (createdAt && typeof createdAt.toDate === 'function') {
              orderDate = createdAt.toDate().toLocaleString("bn-BD");
            } else if (createdAt && typeof createdAt === 'object' && createdAt.seconds) {
              orderDate = new Date(createdAt.seconds * 1000).toLocaleString("bn-BD");
            } else if (createdAt) {
              orderDate = new Date(createdAt).toLocaleString("bn-BD");
            } else {
              orderDate = "N/A";
            }
          }
          return {
            ...d.data(),
            id: d.id,
            displayId: (d.data() as any).orderId || d.id,
            date: orderDate,
            shortId: (d.data() as any).shortId || String((d.data() as any).orderId || d.id).slice(-6).toUpperCase()
          };
        });
        
        if (!isInitialOrderLoadRef.current) {
          const hasNewOrder = snapshot.docChanges().some(change => change.type === "added");
          if (hasNewOrder && isAdmin) {
            toast.success("নতুন অর্ডার এসেছে! 🛒", {
              duration: 5000,
              icon: "🎉",
              style: { borderRadius: "10px", background: "#333", color: "#fff" },
            });
            playNotificationSound();
          }
        }
        isInitialOrderLoadRef.current = false;
        setOrderHistory(orders);
      },
      (err) => {
        const isQuota = err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED";
        if (isQuota) {
          setIsQuotaExceeded(true);
        }
        if (err.code !== "permission-denied" && !isQuota) {
          console.error("Orders listener error:", err);
        }
      }
    );
    const refundQuery = isAdmin 
      ? query(collection(db, "refund_requests"), orderBy("createdAt", "desc"), limit(100))
      : query(collection(db, "refund_requests"), where("userId", "==", user?.uid || ""), orderBy("createdAt", "desc"), limit(20));
    const unsubRefunds = onSnapshot(refundQuery, (snapshot) => {
      setRefundRequests(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
    }, (err) => {
      const isQuota = err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED";
      if (isQuota) {
        setIsQuotaExceeded(true);
      }
      if (err.code !== "permission-denied" && !isQuota) {
        console.error("Refund requests listener error:", err);
      }
    });
    let unsubIncompleteOrders = () => {};
    if (isAdmin) {
      const incOrdersQuery = query(collection(db, "incomplete_orders"), orderBy("updatedAt", "desc"), limit(300));
      let firstIncompleteSnapshot = true;
      const seenIncompleteIds = new Set<string>();
      unsubIncompleteOrders = onSnapshot(incOrdersQuery, (snapshot) => {
        // New incomplete order (a customer left their number): sound + message, never on the first load
        // (a record is saved while the number is still being typed, so wait for a full number)
        const fresh = snapshot.docChanges().filter((ch) => {
          const id = ch.doc.id;
          if (firstIncompleteSnapshot) {
            seenIncompleteIds.add(id);
            return false;
          }
          if (ch.type === "removed" || seenIncompleteIds.has(id) || ch.doc.metadata.hasPendingWrites) return false;
          const data = ch.doc.data() as any;
          if (normalizeBdPhone(String(data.phone || "")).length < 11 || data.archived === true) return false;
          seenIncompleteIds.add(id);
          return true;
        });
        firstIncompleteSnapshot = false;
        if (fresh.length > 0) {
          const d = fresh[0].doc.data() as any;
          const who = `${d.name && d.name !== "অজ্ঞাত ক্রেতা" ? d.name + " · " : ""}${d.phone || ""}`;
          const item = d.items?.[0]?.name ? ` · ${String(d.items[0].name).slice(0, 40)}` : "";
          toast(`নতুন ইনকমপ্লিট অর্ডার${fresh.length > 1 ? ` (${fresh.length}টি)` : ""}: ${who}${item}`, {
            id: "new-incomplete",
            duration: 6000,
            icon: "🛒",
          });
          playIncompleteAlert();
          try {
            if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.visibilityState !== "visible") {
              new Notification("নতুন ইনকমপ্লিট অর্ডার", { body: `${who}${item}`, tag: "ishopbd-incomplete" });
            }
          } catch {}
        }
        const list = snapshot.docs.map(d => {
          const data = d.data() as any;
          return {
            id: d.id,
            ...data,
            phone: data.phone || data.customerPhone || "কার্টে আছে (Cart)",
            name: data.name || data.customerName || "অজ্ঞাত ক্রেতা",
            date: data.date || (data.updatedAt?.seconds ? new Date(data.updatedAt.seconds * 1000).toLocaleString("bn-BD") : "কিছুক্ষণ আগে")
          };
        });
        list.sort((a: any, b: any) => {
          const aTime = a.updatedAt?.seconds ? a.updatedAt.seconds * 1000 : (a.updatedAt ? new Date(a.updatedAt).getTime() : 0);
          const bTime = b.updatedAt?.seconds ? b.updatedAt.seconds * 1000 : (b.updatedAt ? new Date(b.updatedAt).getTime() : 0);
          return bTime - aTime;
        });
        setIncompleteOrders(list);
      }, (err) => {
        if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") {
          setIsQuotaExceeded(true);
        }
        console.warn("Incomplete orders listener error:", err);
      });
    }
    return () => {
      unsubOrders();
      unsubRefunds();
      unsubIncompleteOrders();
    };
  }, [user, isAdmin, isQuotaExceeded]);
  // Stock ledger: when the ledger was switched on. Orders created before this are left alone.
  const [stockLedgerStartedAtMs, setStockLedgerStartedAtMs] = useState<number | null>(null);
  const stockLedgerStartRef = useRef<number | null>(null);
  useEffect(() => {
    stockLedgerStartRef.current = stockLedgerStartedAtMs;
  }, [stockLedgerStartedAtMs]);
  useEffect(() => {
    if (!user || !isAdmin || isQuotaExceeded) return;
    let cancelled = false;
    (async () => {
      try {
        const ref = doc(db, STOCK_LEDGER_CONFIG.collection, STOCK_LEDGER_CONFIG.id);
        const snap = await getDoc(ref);
        let startedAtMs = Number(snap.exists() ? (snap.data() as any)?.startedAtMs : 0) || 0;
        if (!startedAtMs) {
          startedAtMs = Date.now();
          await setDoc(ref, { startedAtMs, startedAt: new Date(startedAtMs).toISOString() }, { merge: true });
        }
        if (!cancelled) setStockLedgerStartedAtMs(startedAtMs);
      } catch (err) {
        console.warn("Stock ledger is off (could not read or create its start date)", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin, isQuotaExceeded]);

  // Keep stock in step with orders: take it for live orders, give it back for cancelled, returned
  // (including courier cancels) and deleted ones. Each order is handled in a transaction, so it is
  // never counted twice even with several admin devices open.
  const stockSyncBusyRef = useRef<Set<string>>(new Set());
  const stockSyncFailedAtRef = useRef<Map<string, number>>(new Map());
  useEffect(() => {
    if (!isAdmin || !stockLedgerStartedAtMs || !Array.isArray(orderHistory) || orderHistory.length === 0) return;
    const now = Date.now();
    const pending = orderHistory.filter((o: any) => {
      if (!o?.id || stockSyncBusyRef.current.has(String(o.id))) return false;
      const failedAt = stockSyncFailedAtRef.current.get(String(o.id));
      if (failedAt && now - failedAt < 60_000) return false;
      return orderNeedsStockSync(o, stockLedgerStartedAtMs);
    });
    if (pending.length === 0) return;
    pending.forEach((o: any) => stockSyncBusyRef.current.add(String(o.id)));
    (async () => {
      for (const o of pending) {
        const id = String(o.id);
        try {
          await reconcileOrderStock(db, id, { ledgerStartedAtMs: stockLedgerStartedAtMs });
          stockSyncFailedAtRef.current.delete(id);
        } catch (err) {
          stockSyncFailedAtRef.current.set(id, Date.now());
          console.warn(`Stock sync failed for order ${id}`, err);
        } finally {
          stockSyncBusyRef.current.delete(id);
        }
      }
    })();
  }, [orderHistory, isAdmin, stockLedgerStartedAtMs]);

  // Back / Forward return you to where you were on each page (e.g. halfway down the home page)
  // instead of the top. The app swaps views without a page load, so the browser cannot do this itself.
  const scrollMemoryRef = useRef<Map<string, number>>(new Map());
  const restoringScrollRef = useRef(false);
  useEffect(() => {
    try {
      if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
    } catch {}
    const keyNow = () => window.location.pathname + window.location.search;
    let raf = 0;
    const onScroll = () => {
      if (restoringScrollRef.current) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => scrollMemoryRef.current.set(keyNow(), window.scrollY));
    };
    let restoreTimer: number | undefined;
    const onPop = () => {
      const target = scrollMemoryRef.current.get(keyNow());
      if (!target || target <= 0) return;
      restoringScrollRef.current = true;
      let tries = 0;
      const attempt = () => {
        tries += 1;
        const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
        // Wait (up to ~1 s) until the page is tall enough again, then jump straight there.
        if (maxScroll >= target - 2 || tries >= 20) {
          window.scrollTo({ top: Math.min(target, Math.max(0, maxScroll)), behavior: "instant" as ScrollBehavior });
          restoringScrollRef.current = false;
          return;
        }
        restoreTimer = window.setTimeout(attempt, 50);
      };
      requestAnimationFrame(() => requestAnimationFrame(attempt));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPop);
      cancelAnimationFrame(raf);
      if (restoreTimer) window.clearTimeout(restoreTimer);
    };
  }, []);

  // Background Poller for Abandoned Carts Auto SMS
  useEffect(() => {
    if (!isAdmin || siteConfig?.isReminderSmsEnabled === false) return; // Only run when admin is logged in & reminders enabled
    const checkAbandonedCarts = async () => {
      const oneHourAgo = Date.now() - (60 * 60 * 1000);
      
      for (const cart of incompleteOrders) {
        // Never remind: drafts in the archive, or of a customer who has ordered since (those are deleted)
        if (cart.archived === true || orderPlacedAfterDraft(cart, orderHistory)) continue;
        if (!cart.smsSent && cart.updatedAt?.toMillis && cart.updatedAt.toMillis() < oneHourAgo && cart.phone && cart.phone.length >= 11) {
          try {
            // First mark it as sent so we don't send multiple times
            await setDoc(doc(db, "incomplete_orders", cart.id), { smsSent: true }, { merge: true });
            
            // Call SMS API with product name & short URL
            const firstItem = cart.items?.[0];
            const matchedProduct = products.find((p: any) => p.id === firstItem?.id);
            const rawProdName = firstItem?.name || matchedProduct?.name || 'আপনার পছন্দের পণ্য';
            const cleanProdName = rawProdName.length > 28 ? rawProdName.substring(0, 28) + '...' : rawProdName;
            const prodPath = matchedProduct ? getProductPath(matchedProduct) : (firstItem?.id ? `/p/${firstItem.id}` : '');
            const shortUrl = prodPath ? `https://ishopbd.com${prodPath}` : 'https://ishopbd.com';
            const custName =
              cart.name && cart.name !== 'অজ্ঞাত ক্রেতা' && cart.name !== 'অজ্ঞাত কাস্টমার'
                ? `প্রিয় ${cart.name}`
                : 'প্রিয় গ্রাহক';

            const message = `${custName}, আপনি iShop BD-তে "${cleanProdName}" কিনতে চেয়েছিলেন। আপনি কি প্রোডাক্টটি নিতে আগ্রহী? অর্ডারটি সম্পন্ন করতে ভিজিট করুন: ${shortUrl} ধন্যবাদ!`;
            const adminHeaders = await getAdminAuthHeaders(true);

            // 1. Try WhatsApp dispatch first (free up to 1,000 conversations/month on Meta Cloud API)
            let sentViaWhatsApp = false;
            try {
              if (!hasNodeApi()) throw new Error("dev-only route"); // live site has no WhatsApp sender: use SMS
              const waRes = await fetch("/api/send-whatsapp", {
                method: "POST",
                headers: adminHeaders,
                body: JSON.stringify({
                  phone: cart.phone,
                  message: message
                })
              });
              const waData = await waRes.json();
              if (waData.success) {
                sentViaWhatsApp = true;
                await setDoc(doc(db, "incomplete_orders", cart.id), { whatsappSent: true, smsSent: true }, { merge: true });
                console.log("Auto abandoned cart WhatsApp sent to", cart.phone);
              }
            } catch (waErr) {
              console.warn("WhatsApp auto-dispatch error, falling back to SMS:", waErr);
            }

            // 2. Fallback to SIM SMS if WhatsApp is not sent
            if (!sentViaWhatsApp) {
              await fetch("/api/send-sms", {
                method: "POST",
                headers: adminHeaders,
                body: JSON.stringify({
                  phone: cart.phone,
                  message: message
                })
              });
              console.log("Auto abandoned cart SMS sent to", cart.phone);
            }
          } catch (e) {
            console.error("Failed to send auto abandoned cart SMS", e);
          }
        }
      }
    };
    const intervalId = setInterval(checkAbandonedCarts, 5 * 60 * 1000); // Check every 5 minutes
    return () => clearInterval(intervalId);
  }, [incompleteOrders, orderHistory, isAdmin, siteConfig?.isReminderSmsEnabled]);
  const handleSyncMockData = async () => {
    if (!isAdminVerified || isQuotaExceeded) return;
    if (!confirm("আমরা ক? নিশ্চিত?")) return;
    
    setIsSyncingData(true);
    try {
      let catAdded = 0;
      let prodAdded = 0;
      // Sync Categories
      for (const cat of default_categories) {
        const exists = categories.find(c => c.name === cat.name);
        if (!exists) {
          await addDoc(collection(db, "categories"), { name: cat.name }).catch(err => handleFirestoreError(err, OperationType.CREATE, "categories"));
          catAdded++;
        }
      }
      // Sync Products
      for (const prod of default_products) {
        const existingProd = products.find(p => p.name === prod.name);
        if (!existingProd) {
          const { id, ...pData } = prod;
          await addDoc(collection(db, "products"), {
            ...pData,
            createdAt: new Date().toISOString(),
            deleted: false
          }).catch(err => handleFirestoreError(err, OperationType.CREATE, "products"));
          prodAdded++;
        } else {
          // If it exists, make sure the trending flag matches the code if it's explicitly set in default_products
          if (prod.isTrending !== existingProd.isTrending) {
             await updateDoc(doc(db, "products", existingProd.id), {
               isTrending: !!prod.isTrending
             }).catch(err => handleFirestoreError(err, OperationType.UPDATE, `products/${existingProd.id}`));
             prodAdded++; // Count as updated/synced
          }
        }
      }
      alert(`সিঙ্ক সফল! ${catAdded}টি ক্যাটাগরি এবং ${prodAdded}টি প্রোডাক্ট যোগ করা হয়েছে।`);
    } catch (err: any) {
      console.error("Sync failed", err);
      if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") setIsQuotaExceeded(true);
      alert("ডাটা সিঙ্ক করতে সমস্যা হয়েছে।");
    } finally {
      setIsSyncingData(false);
    }
  };
  const handleAdminImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    type: "product" | "banner" | "banner-mobile" | "campaign" = "product",
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const options = {
        maxSizeMB: 0.2, // Reduced to 200KB to fit Firestore 1MB limit
        maxWidthOrHeight: 1600,
        useWebWorker: true,
      };
      const compressedFile = await compressImageFile(file, options);
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        if (type === "product") {
          setEditingProduct((prev: any) => ({
            ...(prev || {}),
            image: dataUrl,
          }));
        } else if (type === "campaign") {
          setEditingCampaign((prev: any) => ({
            ...(prev || {}),
            image: dataUrl,
          }));
        } else {
          // "banner" = computer image, "banner-mobile" = separate phone image
          const field = type === "banner-mobile" ? "mobileImage" : "image";
          if (editingBanner) {
            setEditingBanner((prev: any) => ({ ...(prev || {}), [field]: dataUrl }));
          } else {
            setNewBanner((prev: any) => ({ ...(prev || {}), [field]: dataUrl }));
          }
        }
        e.target.value = ""; // allow choosing the same file again
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Compression error:", error);
      alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
    }
  };
  const handleSaveBanner = async () => {
    const bannerData = editingBanner || newBanner;
    if (!bannerData.image) {
      alert("ইমেজ প্রয়োজন!");
      return;
    }
    try {
      if (isQuotaExceeded) {
        toast.error("Quota exceeded, cannot save data at the moment.");
        return;
      }
      let updatedBanners: any[] = [];
      if (editingBanner?.id) {
        // Update existing
        const updatedObj = {
          title: editingBanner.title || "",
          subtitle: editingBanner.subtitle || "",
          image: editingBanner.image,
          mobileImage: editingBanner.mobileImage || "",
          type: editingBanner.type || "hero",
          objectPosition: editingBanner.objectPosition || "50% 50%",
          linkedProductId: editingBanner.linkedProductId || "",
          titleFont: editingBanner.titleFont || "font-ador",
          titleWeight: editingBanner.titleWeight || "black",
          titleSize: editingBanner.titleSize || "text-2xl md:text-4xl",
          subtitleFont: editingBanner.subtitleFont || "font-ador",
          subtitleWeight: editingBanner.subtitleWeight || "bold",
          subtitleSize: editingBanner.subtitleSize || "text-sm md:text-base",
          updatedAt: new Date().toISOString(),
        };
        // A picture shown through /api/embedded-image.php is only a link to the stored picture:
        // never write the link back over the picture itself
        const isEmbeddedLink = (v: any) => typeof v === "string" && v.startsWith("/api/embedded-image.php");
        const toSave: any = { ...updatedObj };
        if (isEmbeddedLink(toSave.image)) delete toSave.image;
        if (isEmbeddedLink(toSave.mobileImage)) delete toSave.mobileImage;
        await updateDoc(doc(db, "banners", editingBanner.id), toSave);
        updatedBanners = activeBanners.map(b => b.id === editingBanner.id ? { ...b, ...updatedObj } : b);
        alert("ব্যানার আপডেট হয়েছে!");
      } else {
        // Add new
        const newObj = {
          ...newBanner,
          title: newBanner.title || "",
          subtitle: newBanner.subtitle || "",
          type: newBanner.type || "hero",
          createdAt: new Date().toISOString(),
          order: activeBanners.length,
        };
        const docRef = await addDoc(collection(db, "banners"), newObj);
        updatedBanners = [...activeBanners, { ...newObj, id: docRef.id }];
        alert("ব্যানার যুক্ত হয়েছে!");
      }
      if (updatedBanners.length > 0) {
        setActiveBanners(updatedBanners);
        safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(updatedBanners));
      }
      fetch('/api/invalidate-banner-cache', { method: 'POST', keepalive: true }).catch(() => {});
      setEditingBanner(null);
      setNewBanner({
        title: "",
        subtitle: "",
        image: "",
        color: "bg-primary",
        objectPosition: "50% 50%",
        linkedProductId: "",
        titleFont: "font-ador",
        titleWeight: "black",
        titleSize: "text-2xl md:text-4xl",
        subtitleFont: "font-ador",
        subtitleWeight: "bold",
        subtitleSize: "text-sm md:text-base",
        type: "hero",
      });
    } catch (err) {
      console.error(err);
      alert("সেভ করতে সমস্যা হয়েছে।");
    }
  };
  const handleSaveSiteConfig = async (config: any) => {
    if (!config) return;
    try {
      if (isQuotaExceeded) {
        toast.error("Quota exceeded, cannot save data at the moment.");
        return;
      }
      const sitePayload = {
        couponCode: config.couponCode,
        isCouponPublic: config.isCouponPublic,
        whatsappNumber: config.whatsappNumber,
        bkashNumber: config.bkashNumber,
        nagadNumber: config.nagadNumber,
        rocketNumber: config.rocketNumber,
        bankDetails: config.bankDetails,
        aboutUs: config.aboutUs,
        privacyPolicy: config.privacyPolicy,
        refundPolicy: config.refundPolicy,
        termsAndConditions: config.termsAndConditions,
        checkoutWarningText: config.checkoutWarningText || "",
        smsTemplateStart: config.smsTemplateStart || "",
        isSmsConfirmEnabled: config.isSmsConfirmEnabled !== undefined ? config.isSmsConfirmEnabled : true,
        isReminderSmsEnabled: config.isReminderSmsEnabled !== undefined ? config.isReminderSmsEnabled : true,
        smsTemplateEnd: config.smsTemplateEnd || "",
        supportPhone1: config.supportPhone1,
        supportPhone2: config.supportPhone2,
        facebookUrl: config.facebookUrl,
        isAiEnabled: config.isAiEnabled ?? false,
        isCodEnabled: config.isCodEnabled ?? true,
        isBkashEnabled: config.isBkashEnabled ?? true,
        isNagadEnabled: config.isNagadEnabled ?? true,
        isRocketEnabled: config.isRocketEnabled ?? true,
        isBankEnabled: config.isBankEnabled ?? true,
        computerAppUrl: config.computerAppUrl || "",
        androidAppUrl: config.androidAppUrl || "",
        iphoneAppUrl: config.iphoneAppUrl || "",
        promoPopupEnabled: config.promoPopupEnabled !== undefined ? config.promoPopupEnabled : false,
        promoPopupImage: config.promoPopupImage || "",
        promoPopupLink: config.promoPopupLink || "",
        updatedAt: new Date().toISOString(),
        geminiApiKey: "",
        steadfastApiKey: "",
        steadfastSecretKey: "",
        steadfastWebhookSecret: "",
        pathaoClientId: "",
        pathaoClientSecret: "",
        pathaoUsername: "",
        pathaoPassword: ""
      };
      try {
        await setDoc(doc(db, "config", "site"), sitePayload, { merge: true });
      } catch (siteErr: any) {
        if (siteErr?.code === "permission-denied" || /permission/i.test(siteErr?.message || "")) {
          const headers = await getAdminAuthHeaders(true);
          const apiRes = await fetch("/api/admin/site-config", {
            method: "POST",
            headers,
            body: JSON.stringify(sitePayload),
          });
          const apiJson = await apiRes.json().catch(() => ({}));
          if (!apiRes.ok || !apiJson.success) {
            throw new Error(apiJson.error || siteErr.message);
          }
        } else {
          throw siteErr;
        }
      }
      if (adminKeys) {
        const keysPayload = {
          steadfastApiKey: adminKeys.steadfastApiKey || "",
          steadfastSecretKey: adminKeys.steadfastSecretKey || "",
          steadfastWebhookSecret: adminKeys.steadfastWebhookSecret || "",
          geminiApiKey: adminKeys.geminiApiKey || "",
          pathaoClientId: adminKeys.pathaoClientId || "",
          pathaoClientSecret: adminKeys.pathaoClientSecret || "",
          pathaoUsername: adminKeys.pathaoUsername || "",
          pathaoPassword: adminKeys.pathaoPassword || "",
          smsApiKey: adminKeys.smsApiKey || "",
          smsSenderId: adminKeys.smsSenderId || "",
          updatedAt: new Date().toISOString()
        };
        try {
          await setDoc(doc(db, "admin_config", "keys"), keysPayload, { merge: true });
        } catch (keysErr: any) {
          if (keysErr?.code === "permission-denied" || /permission/i.test(keysErr?.message || "")) {
            const headers = await getAdminAuthHeaders(true);
            const apiRes = await fetch("/api/admin/keys", {
              method: "POST",
              headers,
              body: JSON.stringify(keysPayload),
            });
            const apiJson = await apiRes.json().catch(() => ({}));
            if (!apiRes.ok || !apiJson.success) {
              throw new Error(apiJson.error || keysErr.message);
            }
          } else {
            throw keysErr;
          }
        }
      }
      toast.success("সেটিংস সফলভাবে আপডেট হয়েছে!");
    } catch (err: any) {
      console.error("Site Config Error:", err);
      const errMsg = err.response?.data?.error || err.message || err;
      toast.error("সেটিংস আপডেট করা সম্ভব হয়নি। এরর: " + errMsg);
    }
  };
  const handleDeleteBanner = async (id: any) => {
    console.log("Delete banner request for ID:", id);
    if (!id) {
      alert("⚠️ ব্যানার আইডি পাওয়া যায়নি!");
      return;
    }
    const bannerId = String(id);
    const conf = window.confirm("আপনি কি নিশ্চিতভাবে এই ব্যানারটি ডিলিট করতে চান?");
    if (!conf) return;
    try {
      const bannerRef = doc(db, "banners", bannerId);
      await deleteDoc(bannerRef);
      const updatedBanners = activeBanners.filter(b => String(b.id) !== bannerId);
      setActiveBanners(updatedBanners);
      safeSetLocalStorage(STORAGE_KEYS.BANNERS, JSON.stringify(updatedBanners));
      fetch('/api/invalidate-banner-cache', { method: 'POST', keepalive: true }).catch(() => {});
      alert("ব্যানার সফলভাবে মুছে ফেলা হয়েছে!");
      if (editingBanner && String(editingBanner.id) === bannerId) {
        setEditingBanner(null);
      }
    } catch (err: any) {
      console.error("Banner delete error details:", err);
      alert("ব্যানার ডিলিট করতে সমস্যা হয়েছে। দয়া করে ইন্টারনেট কানেকশন চেক করুন।");
    }
  };
  const handleAddAdmin = async () => {
    if (!newAdminEmail || !newAdminPassword) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    try {
      const emailId = newAdminEmail.toLowerCase().trim();
      // Use email as doc ID for admin management if preferred, but rules need to match
      await setDoc(doc(db, "admins", emailId), {
        email: emailId,
        role: newAdminRole,
        password: newAdminPassword,
        phone: newAdminPhone,
        require2FA: true,
        addedBy: user?.email,
        updatedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
      });
      setNewAdminEmail("");
      setNewAdminPassword("");
      setNewAdminPhone("");
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
    } catch (err) {
      console.error(err);
      alert("সেভ করতে সমস্যা হয়েছে।");
    }
  };
  const handleUpdateAdmin = async () => {
    if (!editingAdmin) return;
    try {
      await updateDoc(doc(db, "admins", editingAdmin.id), {
        role: editingAdmin.role,
        password: editingAdmin.password,
        phone: editingAdmin.phone || "",
        require2FA: editingAdmin.require2FA ?? false,
        updatedAt: new Date().toISOString(),
      });
      setEditingAdmin(null);
      alert("অ্যাডমিন আপডেট করা হয়েছে।");
    } catch (err) {
      console.error(err);
      alert("সেভ করতে সমস্যা হয়েছে।");
    }
  };
  const handleDeleteAdmin = async (id: any) => {
    if (!id) {
      alert("ইমেইল এবং পাসওয়ার্ড উভয়ই লিখুন।");
      return;
    }
    const adminId = String(id);
    const conf = window.confirm("আপনি কি নিশ্চিতভাবে এই অ্যাডমিনকে ডিলিট করতে চান?");
    if (!conf) return;
    try {
      console.log("Deleting admin:", adminId);
      await deleteDoc(doc(db, "admins", adminId));
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
    } catch (err: any) {
      console.error("Admin delete error:", err);
      if (err.code === "permission-denied") {
        alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      } else {
        alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
      }
    }
  };
  const handleAdminMultiImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    if ((editingProduct?.images?.length || 0) + files.length > 6) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    Array.from(files).forEach(async (file: File) => {
      try {
        const options = {
          maxSizeMB: 0.2, // Reduced to 200KB to fit Firestore 1MB limit
          maxWidthOrHeight: 1600,
          useWebWorker: true,
        };
        const compressedFile = await compressImageFile(file, options);
        const reader = new FileReader();
        reader.onloadend = () => {
          setEditingProduct((prev: any) => {
            const currentImages = prev?.images || [];
            return {
              ...(prev || {}),
              images: [...currentImages, reader.result as string],
            } as any;
          });
        };
        reader.readAsDataURL(compressedFile);
      } catch (error) {
        console.error("Compression error:", error);
      }
    });
  };
  const removeImage = (index: number) => {
    setEditingProduct((prev: any) => {
      const currentImages = prev?.images || [];
      return {
        ...(prev || {}),
        images: currentImages.filter((_: any, i: number) => i !== index),
      };
    });
  };
  const handleSetPrimaryImage = (index: number) => {
    setEditingProduct((prev: any) => {
      if (!prev || !prev.images || !prev.images[index]) return prev;
      const currentImages = [...(prev.images || [])];
      const selectedImg = currentImages[index];
      const previousPrimary = prev.image;
      currentImages.splice(index, 1);
      if (previousPrimary) {
        currentImages.unshift(previousPrimary);
      }
      return {
        ...prev,
        image: selectedImg,
        images: currentImages,
      };
    });
  };
  const handleVariantImageUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    variantIndex: number,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const options = {
        maxSizeMB: 0.2, // Reduced to 200KB to fit Firestore 1MB limit
        maxWidthOrHeight: 1600,
        useWebWorker: true,
      };
      const compressedFile = await compressImageFile(file, options);
      const reader = new FileReader();
      reader.onloadend = () => {
        setEditingProduct((prev: any) => {
          const currentVariants = [...(prev?.variants || [])];
          if (currentVariants[variantIndex]) {
            currentVariants[variantIndex] = {
              ...currentVariants[variantIndex],
              image: reader.result as string,
            };
          }
          return { ...prev, variants: currentVariants };
        });
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Variant image upload failed", error);
    }
  };
  const addVariant = () => {
    setEditingProduct((prev: any) => {
      const currentVariants = [...(prev?.variants || [])];
      return {
        ...prev,
        variants: [
          ...currentVariants,
          {
            id: Date.now().toString(),
            name: "",
            size: "",
            image: "",
            stock: 50,
            showExactStock: true,
          },
        ],
      };
    });
  };
  const removeVariant = (index: number) => {
    setEditingProduct((prev: any) => {
      const currentVariants = (prev?.variants || []).filter(
        (_: any, i: number) => i !== index,
      );
      return { ...prev, variants: currentVariants };
    });
  };
  const deleteCampaign = async (id: string) => {
    if (!confirm("এই ক্যাম্পেইনটি মুছে ফেলবেন? লিংকটি আর কাজ করবে না।")) return;
    try {
      await deleteDoc(doc(db, "campaigns", id));
      clearCampaignsServerCopy();
      toast.success("Campaign deleted");
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `campaigns/${id}`);
    }
  };
  const saveCampaign = async (e: FormEvent) => {
    e.preventDefault();
    const prepared = prepareCampaignForSave(editingCampaign as any, campaigns as any);
    if (prepared.ok === false) {
      toast.error((prepared as { ok: false; error: string }).error);
      return;
    }
    const data = (prepared as Extract<typeof prepared, { ok: true }>).data;
    try {
      if (editingCampaign?.id) {
        await updateDoc(doc(db, "campaigns", editingCampaign.id), data);
      } else {
        await addDoc(collection(db, "campaigns"), { ...data, createdAt: new Date().toISOString() });
      }
      clearCampaignsServerCopy();
      const link = campaignLink(data.slug);
      let copied = false;
      try {
        await navigator.clipboard.writeText(link);
        copied = true;
      } catch {}
      toast.success(
        `${editingCampaign?.id ? "ক্যাম্পেইন আপডেট হয়েছে" : "ক্যাম্পেইন তৈরি হয়েছে"}${copied ? " · লিংক কপি হয়েছে" : ""}\n${link}`,
        { duration: 5000 },
      );
      if (!data.isActive) toast("এটি এখন Draft: চালু না করা পর্যন্ত কাস্টমার লিংকটি দেখতে পাবে না।", { icon: "ℹ️" });
      setEditingCampaign(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "campaigns");
    }
  };
  const handleDuplicateProduct = (p: Product) => {
    // Scroll to form to show user where to edit
    const formElement = document.getElementById("field-name");
    if (formElement) {
      formElement.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    // Clone the product but clear the ID to make it new
    setEditingProduct({
      ...p,
      id: "", // Important: reset ID so it's treated as a new product
      name: `${p.name} (কপি)`, // Append Bengali 'Copy'
      code: p.code ? `${p.code}-copy-${Math.floor(Math.random() * 10000)}` : "", // Codes should be unique
      variants: (p.variants || []).map(v => ({
        ...v,
        id: Math.random().toString(36).substring(2, 9)
      })),
      createdAt: null,
      updatedAt: null,
      rating: 0,
      reviewCount: 0,
      likes: 0,
      reviews: []
    });
    
    toast.success("প্রোডাক্ট কপি করা হয়েছে। এখন তথ্য পরিবর্তন করে সেভ করুন।");
  };
  const [arrivalIndex, setArrivalIndex] = useState(0);
  const featuredScrollRef = useRef<HTMLDivElement>(null);
  const [featuredScrollPercent, setFeaturedScrollPercent] = useState(0);
  
  const handleFeaturedScroll = () => {
    if (featuredScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = featuredScrollRef.current;
      const totalScrollable = scrollWidth - clientWidth;
      const percent = totalScrollable > 0 ? (scrollLeft / totalScrollable) * 100 : 0;
      setFeaturedScrollPercent(percent);
    }
  };
  const handleFeaturedSliderChange = (percent: number) => {
    if (featuredScrollRef.current) {
      const { scrollWidth, clientWidth } = featuredScrollRef.current;
      const totalScrollable = scrollWidth - clientWidth;
      featuredScrollRef.current.scrollLeft = (percent / 100) * totalScrollable;
    }
  };

  // Auto-scroll Featured Products every 3 seconds
  useEffect(() => {
    if (featuredProducts.length <= 1) return;
    const interval = setInterval(() => {
      const el = featuredScrollRef.current;
      if (el) {
        const isEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 20;
        if (isEnd) {
          el.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          el.scrollBy({ left: 280, behavior: 'smooth' });
        }
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [featuredProducts]);
  useEffect(() => {
    if (newArrivals.length <= 1) return;
    const timer = setInterval(() => {
      setArrivalIndex((prev) => {
        const itemsToShow = window.innerWidth < 768 ? 1 : 5;
        const maxIndex = Math.max(0, newArrivals.length - itemsToShow);
        if (maxIndex <= 0) return 0;
        return (prev + 1) > maxIndex ? 0 : prev + 1;
      });
    }, 4000);
    return () => clearInterval(timer);
  }, [newArrivals.length]);
  // Featured Products slider logic removed as per user request (manual scroll)
  const touchProductsTimestamp = async () => {
    try {
      await setDoc(doc(db, "config", "siteConfig"), {
        productsUpdatedAt: new Date().toISOString()
      }, { merge: true });
      fetch("/api/invalidate-product-cache", { method: "POST" }).catch(() => {});
    } catch (e) {
      console.warn("Failed to update productsUpdatedAt:", e);
    }
  };

  /** Writes the free-delivery partner link on the other products too (both directions). */
  const syncFreeDeliveryPartners = async (savedId: string, data: any): Promise<Record<string, any>> => {
    const patches: Record<string, any> = {};
    const updates = partnerLinkUpdates(savedId, data.freeDeliveryPartnerIds || [], !!data.freeDeliveryPartnerEnabled, products)
      .filter((u) => u.id !== savedId);
    for (const u of updates) {
      const { id, ...fields } = u;
      try {
        await updateDoc(doc(db, "products", id), fields);
        patches[id] = fields;
      } catch (err) {
        console.warn("Could not update the partner product", id, err);
        toast.error("পার্টনার প্রোডাক্টে লিংক সেভ হয়নি। আবার সেভ করুন।");
      }
    }
    return patches;
  };

  const saveProduct = async (e: FormEvent) => {
    e.preventDefault();
    // Validation
    // Colour photos shown through /api/embedded-image.php are only links to the stored photo:
    // put the stored photo back before saving so the link never replaces it
    let variantsToSave: any[] = editingProduct?.variants || [];
    const embeddedVariantIndex = (v: any): number | null => {
      const m = typeof v?.image === "string" ? v.image.match(/^\/api\/embedded-image\.php\?.*[?&]f=variant-(\d+)/) : null;
      return m ? Number(m[1]) : null;
    };
    if (editingProduct?.id && variantsToSave.some((v: any) => embeddedVariantIndex(v) !== null)) {
      try {
        const stored = (await getDoc(doc(db, "products", editingProduct.id))).data()?.variants || [];
        variantsToSave = variantsToSave.map((v: any) => {
          const n = embeddedVariantIndex(v);
          return n !== null && stored[n]?.image ? { ...v, image: stored[n].image } : v;
        });
      } catch (err) {
        console.warn("Could not read the stored colour photos", err);
      }
    }
    const primaryImage = editingProduct?.image || editingProduct?.images?.[0] || editingProduct?.variants?.[0]?.image || "";
    const errors: Record<string, boolean> = {};
    if (!editingProduct?.name) errors.name = true;
    if (!editingProduct?.price) errors.price = true;
    if (!primaryImage) errors.image = true;
    if (!editingProduct?.category) errors.category = true;
    if (Object.keys(errors).length > 0) {
      setProductFormErrors(errors);
      const firstErrorId = `field-${Object.keys(errors)[0]}`;
      const element = document.getElementById(firstErrorId);
      if (element) {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    setProductFormErrors({});
    setIsSavingProduct(true);
    try {
      // Check for duplicate code
      if (editingProduct.code?.trim()) {
        const q = query(
          collection(db, "products"),
          where("code", "==", editingProduct.code.trim()),
          where("deleted", "==", false)
        );
        const querySnapshot = await getDocs(q);
        const existingDocs = querySnapshot.docs.filter(doc => doc.id !== editingProduct.id);
        if (existingDocs.length > 0) {
          alert("এই কোড নাম্বার দিয়ে ইতিমধ্যে একটি প্রোডাক্ট আছে। দয়া করে অন্য একটি কোড ব্যবহার করুন।");
          setProductFormErrors(prev => ({ ...prev, code: true }));
          return;
        }
      }
      // Create a clean object without the 'id' field for new products
      const productData: any = {
        name: editingProduct.name,
        code: editingProduct.code?.trim() || "",
        price: Number(editingProduct.price),
        buyingPrice: Number(editingProduct.buyingPrice || 0),
        originalPrice: Number(
          editingProduct.originalPrice || editingProduct.price,
        ),
        discount: editingProduct.originalPrice
          ? Math.round(
              ((editingProduct.originalPrice - editingProduct.price) /
                (editingProduct.originalPrice || 1)) *
                100,
            )
          : 0,
        image: primaryImage,
        category: editingProduct.category,
        subcategory: editingProduct.subcategory || "",
        description: editingProduct.description || "",
        tags: editingProduct.tags || "",
        videoUrl: editingProduct.videoUrl || "",
        brand: editingProduct.brand || "",
        modelName: editingProduct.modelName || "",
        warranty: editingProduct.warranty || "",
        inTheBox: editingProduct.inTheBox || "",
        features: editingProduct.features || "",
        specifications: editingProduct.specifications || [],
        images: editingProduct.images || [],
        variants: variantsToSave,
        wholesaleTiers: editingProduct.wholesaleTiers || [],
        weight: Number(editingProduct.weight || 0),
        unit: editingProduct.unit || "piece",
        smsName: editingProduct.smsName || "",
        colors: editingProduct.colors || [],
        bundleProductIds: Array.isArray(editingProduct.bundleProductIds)
          ? editingProduct.bundleProductIds.filter((id: string) => id && id !== editingProduct.id)
          : [],
        bundleDiscount: Number(editingProduct.bundleDiscount || 0),
        bundleDiscountType: editingProduct.bundleDiscountType || 'percentage',
        stock: editingProduct.variants && editingProduct.variants.length > 0 && editingProduct.variants.some((v: any) => v && v.stock !== undefined && v.stock !== null)
          ? Math.max(0, editingProduct.variants.reduce((sum: number, v: any) => sum + (Number(v?.stock) || 0), 0))
          : Math.max(0, Number(editingProduct.stock || 0)),
        isTrending: !!editingProduct.isTrending,
        isFreeDelivery: !!editingProduct.isFreeDelivery,
        deliveryCharge: (editingProduct.deliveryCharge !== undefined && editingProduct.deliveryCharge !== null && editingProduct.deliveryCharge !== '' && !isNaN(Number(editingProduct.deliveryCharge)))
          ? Math.max(0, Number(editingProduct.deliveryCharge))
          : null,
        // "Order together, free delivery" partners (a link made from the other product counts too
        // unless the admin changed the list here)
        freeDeliveryPartnerIds: (() => {
          const own = (Array.isArray(editingProduct.freeDeliveryPartnerIds) ? editingProduct.freeDeliveryPartnerIds : []).map(String);
          const reverse = editingProduct._partnersEdited || !editingProduct.id ? [] : products.filter((p: any) => partnerIdsOf(p).includes(String(editingProduct.id))).map((p: any) => String(p.id));
          return Array.from(new Set([...own, ...reverse])).filter((id) => id && id !== editingProduct.id && products.some((p: any) => p.id === id && !p.deleted));
        })(),
        freeDeliveryPartnerEnabled: !!editingProduct.freeDeliveryPartnerEnabled,
        isComingSoon: !!editingProduct.isComingSoon,
        isFlashSale: !!editingProduct.isFlashSale,
        isPublished: editingProduct.isPublished !== false,
        flashSaleEndDate: editingProduct.flashSaleEndDate || "",
        showSizeGuide: !!editingProduct.showSizeGuide,
        sizeGuideData: (() => {
          const rows = cleanSizeRows(editingProduct.sizeGuideData?.rows);
          return rows.length ? { rows } : null;
        })(),
        createdAt: editingProduct.id
          ? editingProduct.createdAt
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
        deleted: false,
      };
      // Safeguard against 1MB firestore limit
      const estimatedSize = JSON.stringify(productData).length;
      if (estimatedSize > 950000) {
        alert("ছবিগুলোর সাইজ অনেক বড় (১ মেগাবাইটের বেশি)। দয়া করে ছোট সাইজের ছবি ব্যবহার করুন অথবা কিছু ছবি বাদ দিন।");
        return;
      }
      if (editingProduct.id) {
        // PHOTO SAFETY: the product list is loaded in "lean" form where real photos are replaced by
        // /api/product-image/... links. Saving those links back used to OVERWRITE the real photo in
        // Firestore (6 products lost their main photo this way). Put the stored photo back for every
        // field that still holds such a link before writing.
        try {
          const storedSnap = await getDoc(doc(db, "products", editingProduct.id));
          const stored: any = storedSnap.exists() ? storedSnap.data() : null;
          if (stored) {
            const restored = restoreProxyImages(productData, stored);
            productData.image = restored.image;
            productData.images = restored.images;
            productData.variants = restored.variants;
          }
        } catch (photoErr) {
          console.warn("Could not verify stored product photos before saving", photoErr);
        }
        await updateDoc(doc(db, "products", editingProduct.id), productData);
        const partnerPatches = await syncFreeDeliveryPartners(editingProduct.id, productData);
        await touchProductsTimestamp();
        
        // Optimistic Update for Quota issues
        const updatedProducts = products.map(p => 
          p.id === editingProduct.id ? { ...productData, id: p.id } as Product : partnerPatches[p.id] ? { ...p, ...partnerPatches[p.id] } as Product : p
        );
        setProducts(updatedProducts);
        saveProductsToCache(updatedProducts, siteConfig?.productsUpdatedAt);
        setEditingProduct(null);
        if (e.target) (e.target as HTMLFormElement).reset();
        alert("Product update successful!");
      } else {
        const docRef = await addDoc(collection(db, "products"), productData);
        const partnerPatches = await syncFreeDeliveryPartners(docRef.id, productData);
        await touchProductsTimestamp();
        
        // Optimistic Update for Quota issues
        const newProducts = [{ ...productData, id: docRef.id } as Product, ...products.map(p => partnerPatches[p.id] ? { ...p, ...partnerPatches[p.id] } as Product : p)];
        setProducts(newProducts);
        saveProductsToCache(newProducts, siteConfig?.productsUpdatedAt);
        setEditingProduct(null);
        if (e.target) (e.target as HTMLFormElement).reset();
        alert("Product added successfully!");
      }
    } catch (err: any) {
      console.error("Save product failed", err);
      const isQuota = err.message?.includes("Quota exceeded") || err.message?.includes("quota") || err.message === "QUOTA_EXCEEDED";
      if (isQuota) setIsQuotaExceeded(true);
      if (err.code === "permission-denied") {
        alert("You do not have permission to modify this data. Please reload the page.");
      } else if (isQuota) {
        alert("Server order/data quota exceeded.");
      } else {
        alert("ডাটা সেভ করতে সমস্যা হয়েছে: " + (err.message || "Unknown error"));
      }
    } finally {
      setIsSavingProduct(false);
    }
  };
  const handleLikeProduct = useCallback(async (productId: string) => {
    if (isQuotaExceeded) return;
    // Prevent multiple simultaneous calls for the same product
    if (likeInProgressRef.current.has(productId)) return;
    likeInProgressRef.current.add(productId);
    // Always read latest value via ref to avoid stale closure bugs
    const isAlreadyLiked = likedProductsRef.current.includes(productId);
    const likeDiff = isAlreadyLiked ? -1 : 1;
    if (!isAlreadyLiked) {
      const likedProd = products.find((p) => p.id === productId) || (selectedProduct?.id === productId ? selectedProduct : null);
      if (likedProd) {
        trackAddToWishlist({
          id: likedProd.id,
          name: likedProd.name,
          price: Number(likedProd.price || 0),
          category: likedProd.category,
        });
      }
    }
    // Optimistic UI update immediately
    setLikedProducts(prev => {
      const next = isAlreadyLiked
        ? prev.filter(id => id !== productId)
        : [...prev, productId];
      localStorage.setItem("ishopbd_liked_products", JSON.stringify(next));
      return next;
    });
    setSelectedProduct(prev => {
      if (prev && prev.id === productId) {
        return { ...prev, likes: Math.max(0, (prev.likes || 0) + likeDiff) };
      }
      return prev;
    });
    setProducts(prev => prev.map(p =>
      p.id === productId
        ? { ...p, likes: Math.max(0, (p.likes || 0) + likeDiff) }
        : p
    ));
    try {
      await updateDoc(doc(db, "products", productId), {
        likes: increment(likeDiff),
      });
      if (user?.uid) {
        await updateDoc(doc(db, "users", user.uid), {
          likedProducts: isAlreadyLiked ? arrayRemove(productId) : arrayUnion(productId),
        }).catch(err => {
          console.warn("Failed to sync likedProducts to user profile", err);
        });
      }
    } catch (err: any) {
      // Revert optimistic update on failure
      setLikedProducts(prev => {
        const reverted = isAlreadyLiked
          ? [...prev, productId]
          : prev.filter(id => id !== productId);
        localStorage.setItem("ishopbd_liked_products", JSON.stringify(reverted));
        return reverted;
      });
      setSelectedProduct(prev => {
        if (prev && prev.id === productId) {
          return { ...prev, likes: Math.max(0, (prev.likes || 0) - likeDiff) };
        }
        return prev;
      });
      setProducts(prev => prev.map(p =>
        p.id === productId
          ? { ...p, likes: Math.max(0, (p.likes || 0) - likeDiff) }
          : p
      ));
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    } finally {
      likeInProgressRef.current.delete(productId);
    }
  }, [isQuotaExceeded, user]);
  const handleRatingProduct = async (productId: string, rating: number) => {
    if (isQuotaExceeded) return;
    try {
      const productRef = doc(db, "products", productId);
      const productSnap = await getDoc(productRef);
      if (productSnap.exists()) {
        const data = productSnap.data();
        const currentRating = data.rating || 0;
        const currentCount = data.reviewCount || 0;
        const newCount = currentCount + 1;
        const newRating = (currentRating * currentCount + rating) / newCount;
        await updateDoc(productRef, {
          rating: Number(newRating.toFixed(1)),
          reviewCount: newCount,
        });
      }
    } catch (err: any) {
      console.error("Failed to rate product", err);
      handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
    }
  };
  const deleteProduct = async (id: any) => {
    console.log("Delete product attempt for ID:", id);
    if (!id) {
      alert("⚠️ অ্যাডমিন আইডি পাওয়া যায়নি, স্যার।");
      return;
    }
    const productId = String(id);
    const conf = window.confirm("⚠️ আপনি কি নিশ্চিতভাবে এই প্রোডাক্টটি ডিলিট করতে চান, স্যার?");
    if (!conf) return;
    try {
      console.log("Log", productId);
      const productRef = doc(db, "products", productId);
      await deleteDoc(productRef);
      await touchProductsTimestamp();
      console.log("Log", productId);
      
      // Optimistic delete for cache/quota issues
      const updatedProducts = products.filter(p => p.id !== productId);
      setProducts(updatedProducts);
      saveProductsToCache(updatedProducts, siteConfig?.productsUpdatedAt);
      alert("প্রোডাক্টটি সফলভাবে ডিলিট করা হয়েছে।");
      if (editingProduct && String(editingProduct.id) === productId) {
        setEditingProduct(null);
      }
    } catch (err: any) {
      console.error("  Product delete error details:", err);
      const isQuota = err.message?.includes("Quota exceeded") || err.message === "QUOTA_EXCEEDED";
      if (isQuota) setIsQuotaExceeded(true);
      if (err.code === "permission-denied") {
        alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      } else if (isQuota) {
        alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      } else {
        alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
      }
    }
  };
  const togglePublishStatus = async (product: Product) => {
    const newStatus = product.isPublished === false;
    try {
      await updateDoc(doc(db, "products", product.id), {
        isPublished: newStatus,
        updatedAt: serverTimestamp()
      });
      await touchProductsTimestamp();
      const updatedProducts = products.map(p => 
        p.id === product.id ? { ...p, isPublished: newStatus } : p
      );
      setProducts(updatedProducts);
      saveProductsToCache(updatedProducts, siteConfig?.productsUpdatedAt);
      toast.success(newStatus ? "Product is now visible on website (Published)" : "Product has been hidden (Unpublished)");
    } catch (err: any) {
      const isQuota = err.message?.includes("Quota exceeded") || err.message === "QUOTA_EXCEEDED";
      if (isQuota) setIsQuotaExceeded(true);
      console.error("Toggle publish status error:", err);
      toast.error("Failed to update status.");
    }
  };
  const saveCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingCategory?.name) return;
    try {
      if (editingCategory.id) {
        await updateDoc(doc(db, "categories", editingCategory.id), {
          name: editingCategory.name,
        });
      } else {
        await setDoc(doc(collection(db, "categories")), {
          name: editingCategory.name,
          createdAt: new Date().toISOString(),
        });
      }
      setEditingCategory(null);
    } catch (err) {
      console.error("Save category failed", err);
      alert("Failed to save data on server. Please check your internet connection or log in again.");
    }
  };
  const [deletingCatId, setDeletingCatId] = useState<string | null>(null);
  const deleteCategory = async (id: any, name: string) => {
    if (!id) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    const categoryId = String(id);
    console.log("Log", { id, categoryId, name });
    
    const conf = window.confirm(`আপনি কি "${name}" ক্যাটাগরি ডিলিট করতে চান?`);
    if (!conf) {
      console.log(" Deletion cancelled by user");
      return;
    }
    setDeletingCatId(categoryId);
    try {
      console.log("Log" + categoryId);
      const docRef = doc(db, "categories", categoryId);
      await deleteDoc(docRef);
      console.log("Log");
      
      // Manual state update as fallback for slow snapshot
      setCategories((prev) => prev.filter((c) => String(c.id) !== categoryId));
      
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      if (editingCategory && String(editingCategory.id) === categoryId) {
        setEditingCategory(null);
      }
    } catch (err: any) {
      console.error(" Category delete error details:", err);
      if (err.code === "permission-denied") {
        alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      } else {
        alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
      }
      handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
    } finally {
      setDeletingCatId(null);
    }
  };
  // Auth & Profile Listener
  useEffect(() => {
    // This listener is now handled in the setup effect to avoid duplication
  }, []);
  const [editingUserBalance, setEditingUserBalance] = useState<any | null>(null);
  const [newBalanceInput, setNewBalanceInput] = useState("");
  const handleEditUserBalance = (u: any) => {
    setEditingUserBalance(u);
    setNewBalanceInput(String(u.balance || 0));
  };
  const confirmBalanceUpdate = async () => {
    if (!editingUserBalance) return;
    const u = editingUserBalance;
    const userId = u.id || u.uid;
    const amountStr = newBalanceInput;
    
    if (amountStr !== "" && !isNaN(Number(amountStr))) {
      const newBalance = Number(amountStr);
      const currentBalance = Number(u.balance) || 0;
      
      setIsSyncingData(true);
      try {
        const userRef = doc(db, "users", userId);
        await updateDoc(userRef, { 
          balance: newBalance,
          updatedAt: serverTimestamp()
        });
        // Add an adjustment transaction
        try {
          await addDoc(collection(db, "transactions"), {
            userId: userId,
            amount: newBalance - currentBalance,
            type: "adjustment",
            description: "Admin manual balance adjustment",
            createdAt: new Date().toISOString(),
            status: "completed"
          });
        } catch (txErr) {
          console.warn("Transaction log failed:", txErr);
          // Don't fail the whole operation if just the log fails
        }
        setUserList(prev => prev.map(usr => (usr.id === userId || usr.uid === userId) ? {...usr, balance: newBalance} : usr));
        toast.success("Balance update successful.");
        setEditingUserBalance(null);
      } catch (err) {
        console.error("Balance update error:", err);
        toast.error("Failed to update balance.");
        try {
          handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
        } catch (e) {
          // ignore re-throw
        }
      } finally {
        setIsSyncingData(false);
      }
    } else {
      toast.error("Please enter a valid number.");
    }
  };
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authModalType, setAuthModalType] = useState<"login" | "signup">("login");
  const [authIdentifier, setAuthIdentifier] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  // Notification States
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unseenNotifCount, setUnseenNotifCount] = useState(0);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [userListSearch, setUserListSearch] = useState("");
  const [isSendingBulkNotif, setIsSendingBulkNotif] = useState(false);
  const [bulkNotifForm, setBulkNotifForm] = useState({ title: "", message: "", link: "" });
  // Bulk SMS State
  const [bulkSmsSelectedPhones, setBulkSmsSelectedPhones] = useState<Set<string>>(new Set());
  const [bulkSmsPage, setBulkSmsPage] = useState(0);
  const [bulkSmsSearch, setBulkSmsSearch] = useState("");
  const [bulkSmsMessage, setBulkSmsMessage] = useState("");
  const [isSendingBulkSms, setIsSendingBulkSms] = useState(false);
  const [bulkSmsResult, setBulkSmsResult] = useState<{ successCount: number; failCount: number; total: number } | null>(null);
  const [bulkSmsProgress, setBulkSmsProgress] = useState<{ batchNum: number; totalBatches: number; sent: number; failed: number; total: number } | null>(null);
  // Individual SMS State
  const [individualSmsOrder, setIndividualSmsOrder] = useState<any>(null);
  const [individualSmsMessage, setIndividualSmsMessage] = useState("");
  const [isSendingIndividualSms, setIsSendingIndividualSms] = useState(false);
  const BULK_SMS_PAGE_SIZE = 100;

  const sendPushToUser = async (userId: string, title: string, body: string, link: string = '/') => {
    try {
      const userDoc = await getDoc(doc(db, 'users', userId));
      if (userDoc.exists()) {
        const token = userDoc.data().fcmToken;
        if (token) {
          await fetch('/api/send-push', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, title, body, link })
          });
        }
      }
    } catch (e) {
      console.warn("Push error:", e);
    }
  };
  function playNotifSound() {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          ctx.resume();
        }
        const now = ctx.currentTime;

        // Warm Low-pass filter to remove any sharpness
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);
        filter.connect(ctx.destination);

        // Tone 1: Gentle Warm Chime (523.25Hz - C5)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(523.25, now);
        gain1.gain.setValueAtTime(0, now);
        gain1.gain.linearRampToValueAtTime(0.025, now + 0.02); // very soft peak
        gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.35); // quick smooth fade
        osc1.connect(gain1);
        gain1.connect(filter);
        osc1.start(now);
        osc1.stop(now + 0.38);

        // Tone 2: Soft Harmonic Chime (659.25Hz - E5)
        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(659.25, now + 0.06);
        gain2.gain.setValueAtTime(0, now + 0.06);
        gain2.gain.linearRampToValueAtTime(0.02, now + 0.08); // very subtle harmonic
        gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
        osc2.connect(gain2);
        gain2.connect(filter);
        osc2.start(now + 0.06);
        osc2.stop(now + 0.48);
        return;
      }
    } catch (e) {}

    try {
      const audio = new Audio(NOTIF_SOUND_URL);
      audio.volume = 0.08; // extremely light and subtle fallback volume
      audio.play().catch(e => console.log("Sound play error:", e));
    } catch (e) {}
  }
  useEffect(() => {
    if (!user || isQuotaExceeded) return;
    const isMaster = masterEmails.includes(user.email || "");
    if (!isMaster && !isAdmin) return; 
    // Users listener for admin management
    setIsUsersLoading(true);
    const q = query(collection(db, "users"), limit(100));
    const unsub = onSnapshot(q, (snapshot) => {
      setUserList(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setIsUsersLoading(false);
    }, (err) => {
      if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") {
        setIsQuotaExceeded(true);
      }
      console.warn("Users sync error:", err.message);
      setIsUsersLoading(false);
    });
    return () => unsub();
  }, [user, isAdmin, isQuotaExceeded]);

  // Notifications Listener - strictly toasts new real-time additions only once, never on initial load or re-renders
  const seenNotifIds = useRef<Set<string>>(new Set());
  const isInitialNotifLoad = useRef(true);

  useEffect(() => {
    if (isQuotaExceeded) return;
    // Determine target user IDs for notifications
    const targetUserIds = ["all"];
    if (user?.uid) {
      targetUserIds.push(user.uid);
    }

    let isFirstBatch = true;

    const unsubNotifs = onSnapshot(
      query(
        collection(db, "notifications"), 
        where("userId", "in", targetUserIds),
        orderBy("createdAt", "desc"), 
        limit(20)
      ),
      (snapshot) => {
        const notifs = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }));
        
        if (isFirstBatch) {
          // Add all existing doc IDs to seen set so they are NEVER toasted
          snapshot.docs.forEach((d) => seenNotifIds.current.add(d.id));
          isFirstBatch = false;
          isInitialNotifLoad.current = false;
        } else {
          // Only toast truly NEW docs added in real-time
          snapshot.docChanges().forEach((change) => {
            if (change.type === "added") {
              const docId = change.doc.id;
              if (!seenNotifIds.current.has(docId)) {
                seenNotifIds.current.add(docId);
                const newNotif: any = change.doc.data();
                if (!newNotif.userId || newNotif.userId === "all" || (user?.uid && newNotif.userId === user.uid)) {
                  playNotifSound();
                  toast.success(newNotif.title || "নিরাপদ শপ বিডি থেকে নতুন নোটিফিকেশন!", {
                    icon: "🔔",
                    duration: 5000,
                    position: "top-right"
                  });
                }
              }
            }
          });
        }
        
        const dismissedStr = localStorage.getItem('dismissedNotifs') || '[]';
        let dismissed: string[] = [];
        try { dismissed = JSON.parse(dismissedStr); } catch(e){}
        const filteredNotifs = notifs.filter((n: any) => !dismissed.includes(n.id) && n.title !== 'dgfdb' && n.title !== 'hhh' && n.message !== 'bcvbc' && n.message !== 'hhh');
        
        // Deduplicate: Each order will have at most ONE notification in the list (the newest one)
        const seenOrderIds = new Set<string>();
        const dedupedNotifs: any[] = [];
        for (const notif of filteredNotifs as any[]) {
          const orderId = notif.orderId || (notif.title?.match(/#([a-zA-Z0-9_-]+)/)?.[1]) || (notif.message?.match(/#([a-zA-Z0-9_-]+)/)?.[1]);
          if (orderId) {
            if (!seenOrderIds.has(orderId)) {
              seenOrderIds.add(orderId);
              dedupedNotifs.push(notif);
            }
          } else {
            dedupedNotifs.push(notif);
          }
        }

        setNotifications(dedupedNotifs);
      },
      (err) => {
        if (err.code !== "permission-denied") {
          handleFirestoreError(err, OperationType.GET, "notifications");
        }
      }
    );
    return () => {
      unsubNotifs();
    };
  }, [user?.uid, isQuotaExceeded]);

  // Compute unseen notification badge count independently without re-subscribing Firestore
  useEffect(() => {
    const lastCheck = userProfile?.lastNotifCheck 
      ? new Date(userProfile.lastNotifCheck).getTime() 
      : (localStorage.getItem("lastNotifCheck") ? Number(localStorage.getItem("lastNotifCheck")) : Date.now() - 86400000);
    
    const unseen = notifications.filter((n: any) => {
      const createdAt = n.createdAt?.seconds 
        ? n.createdAt.seconds * 1000 
        : (n.createdAt ? new Date(n.createdAt).getTime() : Date.now());
      return createdAt > lastCheck;
    }).length;
    setUnseenNotifCount(unseen);
  }, [notifications, userProfile?.lastNotifCheck]);
  const handleDismissNotification = (id: string) => {
    const dismissedStr = localStorage.getItem('dismissedNotifs') || '[]';
    let dismissed: string[] = [];
    try { dismissed = JSON.parse(dismissedStr); } catch(e){}
    if (!dismissed.includes(id)) {
      dismissed.push(id);
      localStorage.setItem('dismissedNotifs', JSON.stringify(dismissed));
    }
    setNotifications(prev => prev.filter(n => n.id !== id));
    setUnseenNotifCount(prev => Math.max(0, prev - 1));
    toast.success("Notification deleted successfully.");
  };
  const handleClearAllNotifications = () => {
    const dismissedStr = localStorage.getItem('dismissedNotifs') || '[]';
    let dismissed: string[] = [];
    try { dismissed = JSON.parse(dismissedStr); } catch(e){}
    const allIds = notifications.map(n => n.id);
    const updatedDismissed = Array.from(new Set([...dismissed, ...allIds]));
    localStorage.setItem('dismissedNotifs', JSON.stringify(updatedDismissed));
    setNotifications([]);
    setUnseenNotifCount(0);
    toast.success("All notifications deleted successfully.");
  };
  const handleSendBulkNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkNotifForm.title || !bulkNotifForm.message) return;
    
    setIsSendingBulkNotif(true);
    try {
      await addDoc(collection(db, "notifications"), {
        ...bulkNotifForm,
        userId: "all",
        createdAt: serverTimestamp(),
        sender: user?.email,
        type: "broadcast"
      });
      setBulkNotifForm({ title: "", message: "", link: "" });
      alert("Notification sent successfully!");
    } catch (err) {
      console.error("Bulk notification error:", err);
      alert("Failed to send notification.");
    } finally {
      setIsSendingBulkNotif(false);
    }
  };
  const handleSendDirectNotification = async (targetUserId: string, targetUserEmail: string) => {
    const title = window.prompt("নোটিফিকেশনের শিরোনাম দিন:");
    if (!title) return;
    const message = window.prompt("বিস্তারিত মেসেজ লিখুন:");
    if (!message) return;
    const link = window.prompt("লিঙ্ক বা প্রোডাক্ট আইডি দিন (Link/ID):", "");
    try {
      await addDoc(collection(db, "notifications"), {
        title,
        message,
        link: link || "",
        userId: targetUserId,
        userEmail: targetUserEmail,
        createdAt: serverTimestamp(),
        sender: user?.email,
        type: "direct"
      });
      alert("Message sent successfully!");
    } catch (err) {
      console.error("Direct notification error:", err);
      alert("ব্যানার যুক্ত হয়েছে!");
    }
  };
  // Bulk SMS: Extract unique phone numbers from all orders
  const allOrderPhones = useMemo(() => {
    const phoneSet = new Set<string>();
    orderHistory.forEach((order: any) => {
      const phone = order.customerPhone;
      if (phone && phone.trim().length >= 11) {
        phoneSet.add(phone.trim());
      }
    });
    return Array.from(phoneSet);
  }, [orderHistory]);
  const handleSendIndividualSms = async () => {
    if (!individualSmsOrder || !individualSmsMessage.trim()) return;
    setIsSendingIndividualSms(true);
    try {
      const adminHeaders = await getAdminAuthHeaders(true);
      const response = await fetch("/api/send-sms", {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          phone: individualSmsOrder.customerPhone || individualSmsOrder.phone,
          message: individualSmsMessage
        })
      });
      const result = await response.json();
      if (result.success) {
        alert("SMS sent successfully!");
        setIndividualSmsOrder(null);
        setIndividualSmsMessage("");
      } else {
        alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
      }
    } catch (err: any) {
      alert("Error sending SMS: " + err.message);
    } finally {
      setIsSendingIndividualSms(false);
    }
  };
  const handleSendBulkSms = async () => {
    if (bulkSmsSelectedPhones.size === 0) {
      alert("ইমেজ প্রয়োজন!");
      return;
    }
    if (!bulkSmsMessage.trim()) {
      alert("ইমেজ প্রয়োজন!");
      return;
    }
    if (!confirm(`আমরা ক? ${bulkSmsSelectedPhones.size}টিতে SMS পাঠাতে চালু\n\nমেসেজ : ${bulkSmsMessage}`)) return;
    setIsSendingBulkSms(true);
    setBulkSmsResult(null);
    setBulkSmsProgress(null);
    try {
      // Use fetch + ReadableStream to read SSE progress events
      const adminToken = sessionStorage.getItem("ishopbd_admin_token") || localStorage.getItem("ishopbd_admin_token") || "";
      const response = await fetch("/api/send-bulk-sms", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "X-Admin-Token": adminToken
        },
        body: JSON.stringify({
          phones: Array.from(bulkSmsSelectedPhones),
          message: bulkSmsMessage
        })
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || err.error || "Server error");
      }
      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          // SSE format: "data: {...}\n\n"
          const lines = buffer.split("\n\n");
          buffer = lines.pop() || "";
          for (const line of lines) {
            const dataLine = line.replace(/^data: /, "").trim();
            if (!dataLine) continue;
            try {
              const event = JSON.parse(dataLine);
              if (event.type === "start") {
                setBulkSmsProgress({ batchNum: 0, totalBatches: event.totalBatches, sent: 0, failed: 0, total: event.total });
              } else if (event.type === "progress" || event.type === "batch_done") {
                setBulkSmsProgress({ batchNum: event.batchNum, totalBatches: event.totalBatches, sent: event.sent, failed: event.failed, total: event.total || bulkSmsSelectedPhones.size });
              } else if (event.type === "done") {
                setBulkSmsResult({ successCount: event.successCount, failCount: event.failCount, total: event.total });
                setBulkSmsProgress(null);
                if (event.successCount > 0) toast.success(`${event.successCount}টা SMS সফলভাবে পাঠানো হয়েছে!`);
                if (event.failCount > 0) toast.error(`${event.failCount}টা SMS পাঠাতে ব্যর্থ হয়েছে?`);
              }
            } catch (_) {}
          }
        }
      }
    } catch (err: any) {
      console.error("Bulk SMS error:", err);
      toast.error("Failed to send SMS: " + (err.message || "অজানা ত্রুটি"));
      setBulkSmsProgress(null);
    } finally {
      setIsSendingBulkSms(false);
    }
  };
  const handleCheckNotifications = async () => {
    setIsNotifOpen(true);
    setUnseenNotifCount(0);
    if (userProfile?.uid && !isQuotaExceeded) {
      try {
        await updateDoc(doc(db, "users", userProfile.uid), {
          lastNotifCheck: new Date().toISOString()
        });
      } catch (err: any) {
        if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") setIsQuotaExceeded(true);
        console.error("Update lastNotifCheck error:", err);
      }
    }
  };
  const handleCustomAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthLoading(true);
    setAuthError(null);
    try {
      let rawIdentifier = authIdentifier.trim();
      
      // Convert Bengali digits (০-৯) to standard digits (0-9)
      const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
      let normalized = rawIdentifier;
      bengaliDigits.forEach((bDigit, idx) => {
        normalized = normalized.split(bDigit).join(String(idx));
      });

      let email = normalized.toLowerCase();
      const digitsOnly = normalized.replace(/\D/g, "");

      // If it contains only digits or phone-like input without '@'
      if (!email.includes("@")) {
        let phone = digitsOnly;
        // Strip BD country code prefix if user entered +880 or 880
        if (phone.startsWith("880") && phone.length === 13) {
          phone = phone.slice(2);
        } else if (phone.startsWith("88") && phone.length === 13) {
          phone = phone.slice(2);
        }
        if (phone.length < 10 || phone.length > 13) {
          throw new Error("সঠিক ফোন নাম্বার দিন (যেমনঃ 017XXXXXXXX)।");
        }
        email = `${phone}@mobile.user`;
      } else {
        if (!email.includes(".") || email.indexOf("@") === 0) {
          throw new Error("সঠিক ইমেইল বা ফোন নাম্বার দিন।");
        }
      }

        const authWithTimeout = <T,>(promise: Promise<T>, timeoutMs = 15000): Promise<T> => {
          return Promise.race([
            promise,
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error("সার্ভার থেকে রেসপন্স পেতে দেরি হচ্ছে। অনুগ্রহ করে ইন্টারনেট কানেকশন চেক করে আবার চেষ্টা করুন।")), timeoutMs)
            )
          ]);
        };

        if (authModalType === "signup") {
          if (!authName.trim()) throw new Error("আপনার নাম লিখুন।");
          if (authPassword.length < 6) throw new Error("পাসওয়ার্ড অন্তত ৬ অক্ষরের হতে হবে।");
          
          const userCred = await authWithTimeout(createUserWithEmailAndPassword(auth, email, authPassword));
          // On signup, update display name
          await updateProfile(userCred.user, {
             displayName: authName.trim()
          });
          toast.success("অ্যাকাউন্ট সফলভাবে তৈরি হয়েছে!");
        } else {
          try {
            await authWithTimeout(signInWithEmailAndPassword(auth, email, authPassword));
          } catch (signInErr: any) {
            // If login failed for a phone number with auth/user-not-found or auth/invalid-credential, try legacy formats if applicable
            if ((signInErr.code === "auth/user-not-found" || signInErr.code === "auth/invalid-credential") && email.endsWith("@mobile.user")) {
              const rawDigits = digitsOnly;
              const altEmail = rawDigits.startsWith("88") ? `${rawDigits.slice(2)}@mobile.user` : `88${rawDigits}@mobile.user`;
              if (altEmail !== email) {
                await authWithTimeout(signInWithEmailAndPassword(auth, altEmail, authPassword));
              } else {
                throw signInErr;
              }
            } else {
              throw signInErr;
            }
          }
          toast.success("সফলভাবে লগইন হয়েছে।");
        }
      
      setIsAuthModalOpen(false);
      setAuthIdentifier("");
      setAuthPassword("");
      setAuthName("");
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        setTimeout(() => setShowPushPrompt(true), 800);
      }
    } catch (err: any) {
      console.error("Auth failed:", err);
      let msg = "অথেন্টিকেশন ব্যর্থ হয়েছে।";
      if (err.code === "auth/user-not-found") msg = "এই একাউন্টটি পাওয়া যায়নি।";
      else if (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") msg = "ভুল পাসওয়ার্ড।";
      else if (err.code === "auth/email-already-in-use") msg = "ইমেইল/ফোন ইতিমধ্যে ব্যবহৃত হচ্ছে।";
      else if (err.code === "auth/invalid-email") msg = "ইমেইল বা ফোন নম্বরের ফরম্যাট সঠিক নয়।";
      else msg = err.message || msg;
      setAuthError(msg);
      toast.error(msg);
    } finally {
      setIsAuthLoading(false);
    }
  };
  const handleLogin = async (
    providerType: "google" | "facebook" = "google",
  ) => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const provider =
        providerType === "google" ? googleProvider : facebookProvider;
      
      const isMobile = typeof navigator !== "undefined" && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
      
      // On mobile devices or restricted webviews, popup is often blocked; fallback to redirect smoothly
      try {
        await signInWithPopup(auth, provider);
        setIsAuthModalOpen(false);
        toast.success("সফলভাবে লগইন হয়েছে।");
        if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
          setTimeout(() => setShowPushPrompt(true), 800);
        }
      } catch (popupErr: any) {
        if (
          isMobile ||
          popupErr.code === "auth/popup-blocked" ||
          popupErr.code === "auth/cancelled-popup-request" ||
          popupErr.code === "auth/popup-closed-by-user"
        ) {
          console.warn("Popup blocked or failed on mobile, attempting redirect signIn:", popupErr);
          await signInWithRedirect(auth, provider);
          return;
        }
        throw popupErr;
      }
    } catch (err: any) {
      console.error("Login failed:", err);
      let errorMsg = "লগইন করতে সমস্যা হয়েছে।";
      if (err.code === "auth/popup-blocked") {
        errorMsg = "পপআপ ব্লক করা হয়েছে! অনুগ্রহ করে ব্রাউজারের পপআপ পারমিশন দিন।";
      } else if (err.code === "auth/unauthorized-domain") {
        errorMsg = "এই ডোমেইনটি (Domain) অথরাইজড নয়। Firebase Console -> Authentication -> Settings -> Authorized Domains-এ আপনার ডোমেইনটি যোগ করুন।";
      } else {
        errorMsg = err.message || errorMsg;
      }
      setAuthError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setIsLoggingIn(false);
    }
  };
  const handleProfileImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    try {
      const options = {
        maxSizeMB: 0.1,
        maxWidthOrHeight: 400,
        useWebWorker: true
      };
      
      const compressedFile = await compressImageFile(file, options);
      const reader = new FileReader();
      reader.readAsDataURL(compressedFile);
      reader.onloadend = async () => {
        const base64data = reader.result as string;
        
        // Save to Firestore
        const userRef = doc(db, "users", user.uid);
        try {
          await updateDoc(userRef, {
            photoURL: base64data
          });
          
          // Update local state if needed
          setUserProfile((prev: any) => prev ? { ...prev, photoURL: base64data } : { photoURL: base64data });
          alert("Profile picture updated successfully!");
        } catch (dbErr) {
          handleFirestoreError(dbErr, OperationType.UPDATE, `users/${user.uid}`);
          alert("ডাটাবেজে ছবি সেভ করতে সমস্যা হয়েছে।");
        }
      };
    } catch (error) {
      console.error("Profile image upload error:", error);
      alert("ছবি আপলোড করতে সমস্যা হয়েছে।");
    }
  };
  const handleLogout = async () => {
    try {
      if (user) {
        localStorage.removeItem(`admin_verified_${user.uid}`);
        sessionStorage.removeItem(`admin_verified_${user.uid}`);
      }
      await signOut(auth);
      setIsProfileOpen(false);
      setIsAdminVerified(false);
    } catch (err) {
      console.error("Logout failed", err);
    }
  };
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [depositAmount, setDepositAmount] = useState("500");
  const [depositMethod, setDepositMethod] = useState<
    "bkash" | "nagad" | "bank"
  >("bkash");
  const [depositTrxId, setDepositTrxId] = useState("");
  const handleDepositSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !userProfile) return;
    const amount = parseInt(depositAmount);
    if (isNaN(amount) || amount <= 0) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    if (!depositTrxId) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    setIsPaymentSimulating(true);
    try {
      const userRef = doc(db, "users", user.uid);
      const txRef = doc(collection(db, "transactions"));
      await setDoc(txRef, {
        userId: user.uid,
        amount,
        type: "deposit",
        method: depositMethod,
        trxId: depositTrxId,
        description: `Wallet Deposit via ${depositMethod.toUpperCase()}`,
        status: "completed",
        createdAt: new Date().toISOString(),
      });
      await updateDoc(userRef, {
        balance: (userProfile.balance || 0) + amount,
        updatedAt: serverTimestamp(),
      });
      setIsDepositModalOpen(false);
      setDepositTrxId("");
      alert(`${amount} টাকা আপনার ওয়ালেটে সফলভাবে যোগ করা হয়েছে!`);
    } catch (err) {
      console.error("Deposit failed", err);
      alert("Failed to deposit money.");
    } finally {
      setIsPaymentSimulating(false);
    }
  };
// Remove unused client-side SDK initialization
// const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  // Who is chatting: the name and number the customer typed in the chat, or what the shop
  // already knows (account, saved delivery details). Kept on this device.
  const [storedChatIdentity, setStoredChatIdentity] = useState<{ name: string; phone: string }>(() => {
    try {
      const r = JSON.parse(localStorage.getItem("ishopbd_chat_identity") || "null");
      if (r && typeof r.name === "string") return { name: r.name, phone: String(r.phone || "") };
    } catch {}
    return { name: "", phone: "" };
  });
  const chatIdentity = useMemo(() => {
    const profileName = String(userProfile?.displayName || savedProfiles?.[0]?.name || checkoutName || "").trim();
    const profilePhone = normalizeBdPhone(String(userProfile?.phone || savedProfiles?.[0]?.phone || checkoutPhone || ""));
    return {
      name: storedChatIdentity.name.trim() || profileName,
      phone: normalizeBdPhone(storedChatIdentity.phone) || profilePhone,
    };
  }, [storedChatIdentity, userProfile?.displayName, userProfile?.phone, savedProfiles, checkoutName, checkoutPhone]);
  const saveChatIdentity = async (identity: { name: string; phone: string }) => {
    const clean = { name: identity.name.trim().slice(0, 60), phone: normalizeBdPhone(identity.phone) };
    setStoredChatIdentity(clean);
    try {
      localStorage.setItem("ishopbd_chat_identity", JSON.stringify(clean));
    } catch {}
    // Put the name on a chat that already exists, so the admin sees who it is
    const chatId = user?.uid || sessionId;
    try {
      const ref = doc(db, "support_chats", chatId);
      const snap = await getDoc(ref);
      if (snap.exists()) await updateDoc(ref, { userName: clean.name, userPhone: clean.phone });
    } catch {}
  };

  const saveChatMessage = async (chatId: string, newMessage: any, lastMessageText: string) => {
    const chatPath = `support_chats/${chatId}`;
    const chatRef = doc(db, "support_chats", chatId);
    const who = {
      userName: chatIdentity.name || userProfile?.displayName || "Guest",
      userPhone: chatIdentity.phone || "",
    };
    try {
      const chatDoc = await getDoc(chatRef);
      if (!chatDoc.exists()) {
        await setDoc(chatRef, {
          userId: chatId,
          ...who,
          lastMessage: lastMessageText,
          lastMessageAt: new Date().toISOString(),
          unreadByAdmin: true,
          messages: [{
            ...newMessage,
            id: newMessage.id || (Date.now().toString() + Math.random().toString(36).substr(2, 9)),
            reactions: newMessage.reactions || {}
          }],
        });
      } else {
        await updateDoc(chatRef, {
          messages: arrayUnion(newMessage),
          lastMessage: lastMessageText,
          lastMessageAt: new Date().toISOString(),
          unreadByAdmin: true,
          ...(chatIdentity.name ? who : {}),
        });
      }
    } catch (err: any) {
      console.error("Save chat message error:", err);
      handleFirestoreError(err, OperationType.WRITE, chatPath);
    }
  };
  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!chatMessage.trim()) return;
    if (isQuotaExceeded) {
      toast.error("Quota exceeded, cannot save data at the moment.");
      return;
    }
    const userText = chatMessage;
    const chatId = user?.uid || sessionId;
    const newMessage = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      text: userText,
      replyTo: chatReplyingTo ? (chatReplyingTo.text || "Media") : null,
      senderId: chatId,
      senderName: chatIdentity.name || userProfile?.displayName || "Customer",
      isAdmin: false,
      createdAt: new Date().toISOString(),
      reactions: {}
    };
    setChatMessage("");
    setChatReplyingTo(null);
    try {
      await saveChatMessage(chatId, newMessage, userText);
    } catch (err: any) {
      toast.error("মেসেজ পাঠাতে সমস্যা হয়েছে।");
      return;
    }
    try {
      if (!siteConfig?.isAiEnabled) {
        return; // Don't reply if AI is disabled
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userText || "",
          chatHistory: (chatMessages || []).slice(-10).map((m: any) => ({
            role: m.isAdmin ? "assistant" : "user",
            content: m.text || ""
          }))
        })
      });
      
      const data = await response.json();
      const aiResponseText = data.reply || data.text || "দুঃখিত, আমি এই মুহূর্তে উত্তর দিতে পারছি না। অনুগ্রহ করে আমাদের হেল্পলাইনে যোগাযোগ করুন।";
      
      const aiMessage = {
        id: "ai_" + Date.now().toString(),
        text: aiResponseText,
        senderId: "ai_assistant",
        senderName: "i SHOP BD AI",
        isAdmin: true,
        createdAt: new Date().toISOString(),
        reactions: {}
      };
      const chatRef = doc(db, "support_chats", chatId);
      try {
        await updateDoc(chatRef, {
          messages: arrayUnion(aiMessage),
          lastMessage: aiResponseText,
          lastMessageAt: new Date().toISOString(),
        });
      } catch (err: any) {
        console.error("Gemini AI Firestore update error:", err);
        handleFirestoreError(err, OperationType.UPDATE, `support_chats/${chatId}`);
      }
    } catch (err: any) {
      console.error("Gemini AI generation error:", err);
    }
  };
  const selectChat = async (chat: any) => {
    setSelectedChat(chat);
    if (chat.unreadByAdmin) {
      try {
        const chatRef = doc(db, "support_chats", chat.id);
        await updateDoc(chatRef, { unreadByAdmin: false });
      } catch (err) {
        console.error("Error clearing unread flag:", err);
        handleFirestoreError(err, OperationType.UPDATE, `support_chats/${chat.id}`);
      }
    }
  };
  const handleAdminReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!replyMessage.trim() || !selectedChat) return;
    const replyText = replyMessage;
    const chatRef = doc(db, "support_chats", selectedChat.id);
    const newMessage = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      text: replyText,
      replyTo: adminReplyingTo ? (adminReplyingTo.text || "Media") : null,
      senderId: user?.uid,
      senderName: `${isMasterAdmin ? "Admin" : "Mod"}: ${userProfile?.displayName || "Support"}`,
      isAdmin: true,
      createdAt: new Date().toISOString(),
      reactions: {}
    };
    setReplyMessage("");
    setAdminReplyingTo(null);
    try {
      await updateDoc(chatRef, {
        messages: arrayUnion(newMessage),
        lastMessage: replyText,
        lastMessageAt: new Date().toISOString(),
        unreadByUser: true,
        unreadByAdmin: false,
      });
    } catch (err) {
      console.error("Admin reply error:", err);
    }
  };
  const handleToggleReaction = async (chatId: string, msgIndex: number, reaction: "love" | "like") => {
    try {
      const chatRef = doc(db, "support_chats", chatId);
      const chatDoc = await getDoc(chatRef);
      if (!chatDoc.exists()) return;
      const data = chatDoc.data();
      const messages = [...(data.messages || [])];
      
      if (!messages[msgIndex]) return;
      const msg = { ...messages[msgIndex] };
      if (!msg.reactions) msg.reactions = {};
      
      msg.reactions[reaction] = !msg.reactions[reaction];
      messages[msgIndex] = msg;
      await updateDoc(chatRef, { messages });
    } catch (err) {
      console.error("Reaction error:", err);
    }
  };
  // Customer voice message (recorded inside ChatModal; this only saves it)
  const handleVoiceToggle = async (audio: string, seconds: number) => {
    const chatId = user?.uid || sessionId;
    const newMessage = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      audio,
      audioSeconds: seconds,
      senderId: chatId,
      senderName: chatIdentity.name || userProfile?.displayName || "Customer",
      isAdmin: false,
      createdAt: new Date().toISOString(),
      reactions: {},
    };
    await saveChatMessage(chatId, newMessage, `🎤 ভয়েস মেসেজ (${seconds} সেকেন্ড)`);
    if (chatMessages.some((m: any) => m?.senderId === "ai_assistant" && m?.audioAck)) return;
    try {
      await updateDoc(doc(db, "support_chats", chatId), {
        messages: arrayUnion({
          id: "ai_" + Date.now().toString(),
          text: "আপনার ভয়েস মেসেজ পাওয়া গেছে। আমাদের টিম শুনে শীঘ্রই উত্তর দেবে।",
          senderId: "ai_assistant",
          senderName: "i SHOP BD",
          isAdmin: true,
          audioAck: true,
          createdAt: new Date().toISOString(),
          reactions: {},
        }),
      });
    } catch {}
  };
  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const options = {
        maxSizeMB: 0.2, // Max 200KB for chat images
        maxWidthOrHeight: 1200,
        useWebWorker: true,
      };
      const compressedFile = await compressImageFile(file, options);
      const reader = new FileReader();
      reader.onload = async (event) => {
        const url = event.target?.result as string;
        
        const chatId = user?.uid || sessionId;
        const newMessage = {
          image: url,
          senderId: chatId,
          senderName: chatIdentity.name || userProfile?.displayName || "Customer",
          isAdmin: false,
          createdAt: new Date().toISOString(),
        };
        await saveChatMessage(chatId, newMessage, "Image Message");
        const aiMessage = {
          text: "আপনার ছবি পাওয়া গেছে। আমাদের টিম শীঘ্রই এটি রিভিউ করে আপনার সাথে যোগাযোগ করবে।",
          senderId: "ai_assistant",
          senderName: "i SHOP BD AI",
          isAdmin: true,
          createdAt: new Date().toISOString(),
        };
        const chatRef = doc(db, "support_chats", chatId);
        await updateDoc(chatRef, {
          messages: arrayUnion(aiMessage),
        });
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Chat image compression error:", error);
      alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
    }
  };
  // Admin voice reply (recorded inside the Support tab; this only saves it)
  const handleAdminVoiceToggle = async (audio: string, seconds: number) => {
    if (!selectedChat) return;
    const newMessage = {
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      audio,
      audioSeconds: seconds,
      senderId: user?.uid,
      senderName: `${isMasterAdmin ? "Admin" : "Mod"}: ${userProfile?.displayName || "Support"}`,
      isAdmin: true,
      createdAt: new Date().toISOString(),
      reactions: {},
    };
    await updateDoc(doc(db, "support_chats", selectedChat.id), {
      messages: arrayUnion(newMessage),
      lastMessage: `🎤 ভয়েস মেসেজ (${seconds} সেকেন্ড)`,
      lastMessageAt: new Date().toISOString(),
      unreadByUser: true,
      unreadByAdmin: false,
    });
  };
  const handleAdminChatImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedChat) return;
    try {
      const options = { maxSizeMB: 0.2, maxWidthOrHeight: 1200, useWebWorker: true };
      const compressedFile = await compressImageFile(file, options);
      const reader = new FileReader();
      reader.onload = async (event) => {
        const url = event.target?.result as string;
        const chatRef = doc(db, "support_chats", selectedChat.id);
        const newMessage = {
          id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
          image: url,
          senderId: user?.uid,
          senderName: `${isMasterAdmin ? "Admin" : "Mod"}: ${userProfile?.displayName || "Support"}`,
          isAdmin: true,
          createdAt: new Date().toISOString(),
          reactions: {}
        };
        await updateDoc(chatRef, {
          messages: arrayUnion(newMessage),
          lastMessage: "Image Message",
          lastMessageAt: new Date().toISOString(),
          unreadByUser: true
        });
      };
      reader.readAsDataURL(compressedFile);
    } catch (error) {
      console.error("Chat image compression error:", error);
      alert("ছবি প্রসেস করতে সমস্যা হয়েছে।");
    }
  };
  const simulatePayment = () => {
    setIsPaymentSimulating(true);
    // Simulate payment processing time
    setTimeout(() => {
      const prefix = paymentMethod === "bkash" ? "BK" : 
                     paymentMethod === "nagad" ? "NG" : 
                     paymentMethod === "rocket" ? "RK" : "BN";
      const randomId = prefix + Math.random().toString(36).substring(2, 10).toUpperCase();
      setTransId(randomId);
      setIsPaymentSimulating(false);
      const name = paymentMethod === "bkash" ? "বিকাশ" :
                   paymentMethod === "nagad" ? "নগদ" :
                   paymentMethod === "rocket" ? "রকেট" : "ব্যাংক";
      alert(
        `${name} পেমেন্ট সফলভাবে সম্পন্ন হয়েছে!`,
      );
    }, 2000);
  };
  const handleBuyNow = useCallback((product: Product, color?: string, size?: string, quantity: number = 1, wholesaleSizes?: Record<string, number>) => {
    // If no color provided, try getting first default
    const firstVariant = product.variants && product.variants.length > 0 ? product.variants[0] : null;
    const selectedColor =
      color ||
      (firstVariant ? firstVariant.name : (product.colors && product.colors.length > 0 ? product.colors[0] : undefined));
    
    const itemsToAdd: any[] = [];
    if (wholesaleSizes && Object.keys(wholesaleSizes).length > 0) {
      Object.entries(wholesaleSizes).forEach(([s, q]) => {
        if (q > 0) {
          itemsToAdd.push({ product, quantity: q, color: selectedColor, size: s });
          addToCartInternal(product, selectedColor, s, q); // Auto add to cart!
        }
      });
    } else {
       const selectedSize = size || (firstVariant ? firstVariant.size : undefined);
       itemsToAdd.push({ product, quantity, color: selectedColor, size: selectedSize });
       addToCartInternal(product, selectedColor, selectedSize, quantity); // Auto add to cart!
    }
    
    setCheckoutItems(itemsToAdd);
    setIsProductDetailsOpen(false); // Close details modal when checking out
    setIsCheckoutOpen(true);
    detectLocation();
  }, [detectLocation, setIsProductDetailsOpen, addToCartInternal]);
  const openCartCheckout = () => {
    if (cartItems.length === 0) {
      alert("শপিং কার্ট খালি রয়েছে।");
      return;
    }
    setIsCartDrawerOpen(true);
  };
  const handleMultiOrderInitiate = () => {
    setIsMultiOrderSelectionOpen(true);
  };
  const proceedToCheckoutFromMulti = () => {
    if (cartItems.length === 0) {
      alert("সার্ভারে ডাটা সেভ/ডিলিট করতে সমস্যা হয়েছে। দয়া করে আপনার ইন্টারনেট কানেকশন চেক করুন অথবা আবার লগইন করুন।");
      return;
    }
    setCheckoutItems([...cartItems]);
    setIsMultiOrderSelectionOpen(false);
    setIsCheckoutOpen(true);
    detectLocation();
  };
  // Helper to calculate tiered price
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isProductDetailsOpen && selectedProduct && !userInteractedWithGallery) {
      const allImages = [
        selectedProduct.image,
        ...(selectedProduct.images || []),
        ...(selectedProduct.variants || []).map((v) => v.image).filter(Boolean),
      ].filter((v, i, a) => a.indexOf(v) === i);
      if (allImages.length > 1) {
        interval = setInterval(() => {
          setModalDisplayImage(prev => {
            const currentImg = prev || selectedProduct.image;
            const currentIdx = allImages.indexOf(currentImg);
            const nextIdx = (currentIdx + 1) % allImages.length;
            return allImages[nextIdx];
          });
        }, 4000);
      }
    }
    return () => clearInterval(interval);
  }, [
    isProductDetailsOpen,
    selectedProduct?.id, // Only restart if product changes
    userInteractedWithGallery
  ]);
  const handleReviewImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    if (reviewForm.images.length + files.length > 5) {
      alert("You can upload a maximum of 5 photos.");
      return;
    }
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const options = {
          maxSizeMB: 0.08,
          maxWidthOrHeight: 600,
          useWebWorker: true,
        };
        const compressedFile = await compressImageFile(file, options);
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = reader.result as string;
          setReviewForm((prev) => ({
            ...prev,
            images: [...prev.images, dataUrl],
          }));
        };
        reader.readAsDataURL(compressedFile);
      } catch (error) {
        console.error("Review image compression error:", error);
      }
    }
  };
  const handleFacebookLoginForReview = async () => {
    try {
      await signInWithPopup(auth, facebookProvider);
    } catch (err: any) {
      if (err.code === "auth/popup-blocked" || err.code === "auth/cancelled-popup-request") {
        await signInWithRedirect(auth, facebookProvider);
        return;
      }
      console.error("Facebook login failed", err);
      toast.error("ফেসবুক দিয়ে লগইন করতে সমস্যা হয়েছে।");
    }
  };
  const submitReview = async (productId: string) => {
    const targetProdId = String(productId || selectedProduct?.id || "").trim();
    if (!targetProdId) {
      toast.error("Product information missing. Please refresh and try again.");
      return;
    }

    const finalUserName = user
      ? user.displayName || user.email?.split('@')[0] || "Verified Customer"
      : reviewForm.guestName?.trim() || "Customer";
      
    setIsSubmittingReview(true);
    try {
      const reviewId = `rev_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const newReview: Review = {
        id: reviewId,
        productId: targetProdId,
        productName: selectedProduct?.name || "Product",
        userId: user
          ? user.uid
          : `guest_${Math.random().toString(36).substr(2, 6)}`,
        userName: finalUserName,
        userPhoto: user ? user.photoURL || null : null,
        rating: Math.min(5, Math.max(1, Number(reviewForm.rating) || 5)),
        comment: reviewForm.comment?.trim() || "",
        images: reviewForm.images || [],
        status: "pending",
        createdAt: new Date().toISOString(),
      };

      let submitted = false;

      // 1. Try Backend API via Firebase Admin SDK
      try {
        if (!hasNodeApi()) throw new Error("dev-only route"); // live site: straight to the database
        const res = await fetch("/api/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId: targetProdId, review: newReview }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            submitted = true;
          }
        }
      } catch (apiErr) {
        console.warn("Backend /api/reviews unreachable, trying direct Firestore...", apiErr);
      }

      // 2. Fallback to direct client Firestore if API was not reachable
      if (!submitted) {
        try {
          const reviewRef = doc(db, "products", targetProdId, "reviews", reviewId);
          await setDoc(reviewRef, newReview);
          submitted = true;
        } catch (clientErr) {
          console.warn("Client firestore review save error:", clientErr);
        }
      }

      // Add to adminReviews state if admin panel is active
      setAdminReviews((prev) => [newReview, ...prev.filter(r => r.id !== reviewId)]);

      setReviewForm({ rating: 5, comment: "", images: [], guestName: "" });
      toast.success("Review submitted! It will appear once approved by admin.");
    } catch (err: any) {
      console.error("Failed to submit review:", err);
      toast.error("Failed to submit review. Please try again.");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const fetchAdminReviews = useCallback(async () => {
    setIsAdminReviewsLoading(true);
    try {
      if (!hasNodeApi()) throw new Error("dev-only route"); // live site: straight to the database
      const res = await fetch("/api/admin/reviews");
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.reviews)) {
          setAdminReviews(data.reviews);
          setIsAdminReviewsLoading(false);
          return;
        }
      }
    } catch (apiErr) {
      console.warn("API admin reviews fetch warning, trying client Firestore:", apiErr);
    }

    try {
      const groupSnap = await getDocs(query(collectionGroup(db, "reviews"), limit(200)));
      const reviewsList: Review[] = groupSnap.docs.map(docSnap => {
        const d = docSnap.data();
        const pId = d.productId || docSnap.ref.parent.parent?.id || "";
        return {
          id: docSnap.id,
          productId: pId,
          productName: d.productName || "",
          productImage: d.productImage || "",
          userId: d.userId || "",
          userName: d.userName || d.name || "Customer",
          userPhoto: d.userPhoto || null,
          rating: Number(d.rating) || 5,
          comment: d.comment || "",
          images: Array.isArray(d.images) ? d.images : [],
          status: (d.status as 'pending' | 'approved' | 'rejected') || 'approved',
          createdAt: d.createdAt?.toDate 
            ? d.createdAt.toDate().toISOString() 
            : typeof d.createdAt === 'string' 
            ? d.createdAt 
            : new Date().toISOString()
        };
      });
      reviewsList.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setAdminReviews(reviewsList);
    } catch (err) {
      console.error("Firestore admin reviews query error:", err);
    } finally {
      setIsAdminReviewsLoading(false);
    }
  }, []);

  const handleApproveReview = async (productId: string, reviewId: string) => {
    try {
      let updated = false;
      try {
        if (!hasNodeApi()) throw new Error("dev-only route"); // live site: straight to the database
        const res = await fetch("/api/admin/reviews/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, reviewId, status: "approved" })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            updated = true;
          }
        }
      } catch (e) {}

      if (!updated && productId && reviewId) {
        const reviewRef = doc(db, "products", productId, "reviews", reviewId);
        await updateDoc(reviewRef, { status: "approved", updatedAt: serverTimestamp() });
      }

      setAdminReviews((prev) => prev.map(r => r.id === reviewId ? { ...r, status: "approved" } : r));
      setActiveReviews((prev) => prev.map(r => r.id === reviewId ? { ...r, status: "approved" } : r));
      toast.success("Review approved successfully!");
    } catch (err: any) {
      console.error("Failed to approve review:", err);
      toast.error("Failed to approve review.");
    }
  };

  const handleRejectReview = async (productId: string, reviewId: string) => {
    try {
      let updated = false;
      try {
        if (!hasNodeApi()) throw new Error("dev-only route"); // live site: straight to the database
        const res = await fetch("/api/admin/reviews/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, reviewId, status: "rejected" })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            updated = true;
          }
        }
      } catch (e) {}

      if (!updated && productId && reviewId) {
        const reviewRef = doc(db, "products", productId, "reviews", reviewId);
        await updateDoc(reviewRef, { status: "rejected", updatedAt: serverTimestamp() });
      }

      setAdminReviews((prev) => prev.map(r => r.id === reviewId ? { ...r, status: "rejected" } : r));
      setActiveReviews((prev) => prev.filter(r => r.id !== reviewId));
      toast.success("Review rejected.");
    } catch (err: any) {
      console.error("Failed to reject review:", err);
      toast.error("Failed to reject review.");
    }
  };

  const handleDeleteReviewAdmin = async (productId: string, reviewId: string) => {
    try {
      let deleted = false;
      try {
        if (!hasNodeApi()) throw new Error("dev-only route"); // live site: straight to the database
        const res = await fetch("/api/admin/reviews", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, reviewId })
        });
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            deleted = true;
          }
        }
      } catch (e) {}

      if (!deleted && productId && reviewId) {
        const reviewRef = doc(db, "products", productId, "reviews", reviewId);
        await deleteDoc(reviewRef);
      }

      setAdminReviews((prev) => prev.filter(r => r.id !== reviewId));
      setActiveReviews((prev) => prev.filter(r => r.id !== reviewId));
      toast.success("Review deleted successfully.");
    } catch (err: any) {
      console.error("Failed to delete review:", err);
      toast.error("Failed to delete review.");
    }
  };

  useEffect(() => {
    if (isAdmin && isAdminOpen) {
      fetchAdminReviews();
    }
  }, [isAdmin, isAdminOpen, fetchAdminReviews]);

  const [reviewUnsub, setReviewUnsub] = useState<(() => void) | null>(null);
  const fetchReviews = (productId: string) => {
    if (!productId) {
      setActiveReviews([]);
      setIsReviewsLoading(false);
      return;
    }
    if (reviewUnsub) {
      try {
        reviewUnsub();
      } catch (e) {}
      setReviewUnsub(null);
    }

    // Preserve initial reviews if already attached to selectedProduct
    if (selectedProduct && selectedProduct.id === productId && Array.isArray(selectedProduct.reviews) && selectedProduct.reviews.length > 0) {
      setActiveReviews(selectedProduct.reviews);
      setIsReviewsLoading(false);
    } else {
      setActiveReviews([]);
      setIsReviewsLoading(true);
    }

    // Safety timeout: Ensure loading state never hangs indefinitely (e.g. Firebase offline/slow on localhost)
    const timeoutId = setTimeout(() => {
      setIsReviewsLoading(false);
    }, 2500);

    // 1. Fetch via REST API fallback for instant resolution (dev server only: the live site has no such route)
    if (hasNodeApi()) fetch(`/api/reviews?productId=${encodeURIComponent(productId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.success && Array.isArray(data.reviews)) {
          if (data.reviews.length > 0) {
            setActiveReviews(data.reviews);
          }
          setIsReviewsLoading(false);
          clearTimeout(timeoutId);
        }
      })
      .catch((err) => {
        console.warn("API reviews fetch warning:", err);
      });

    // 2. Realtime listener via client Firestore if available
    if (!isQuotaExceeded) {
      try {
        const q = query(
          collection(db, "products", productId, "reviews"),
          orderBy("createdAt", "desc"),
          limit(20)
        );
        const unsub = onSnapshot(
          q,
          (snapshot) => {
            clearTimeout(timeoutId);
            const reviews = snapshot.docs.map((docSnap) => {
              const d = docSnap.data();
              return {
                id: docSnap.id,
                userId: d.userId || "",
                userName: d.userName || d.name || "Customer",
                userPhoto: d.userPhoto || null,
                rating: Number(d.rating) || 5,
                comment: d.comment || "",
                images: Array.isArray(d.images) ? d.images : [],
                status: (d.status as 'pending' | 'approved' | 'rejected') || 'approved',
                createdAt: d.createdAt?.toDate
                  ? d.createdAt.toDate().toISOString()
                  : typeof d.createdAt === "string"
                  ? d.createdAt
                  : d.createdAt?.seconds
                  ? new Date(d.createdAt.seconds * 1000).toISOString()
                  : new Date().toISOString(),
              } as Review;
            });
            setActiveReviews(reviews);
            setIsReviewsLoading(false);
          },
          (err: any) => {
            console.error("Failed to sync reviews", err);
            setIsReviewsLoading(false);
            if (err.code === "resource-exhausted" || err.message === "QUOTA_EXCEEDED") {
              setIsQuotaExceeded(true);
            }
          }
        );
        setReviewUnsub(() => unsub);
      } catch (e) {
        console.error("Firestore onSnapshot error:", e);
        setIsReviewsLoading(false);
      }
    }
  };
  useEffect(() => {
    if (selectedProduct?.id) {
      fetchReviews(selectedProduct.id);
    } else {
      setActiveReviews([]);
      setIsReviewsLoading(false);
    }
  }, [selectedProduct?.id]);
  const openProductDetails = useCallback((product: Product) => {
    setSelectedProduct(product);
    setTempSelectedQty(1);
    setModalDisplayImage(product.image);
    
    setTempSelectedColor(null);
    setTempSelectedSize(null);
    setColorValError(false);
    setSizeValError(false);
    setUserInteractedWithGallery(false);
    setIsDescriptionExpanded(false);
    setIsProductDetailsOpen(true);
    setIsCheckoutOpen(false); // Close checkout to show product details!
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }, 50);
  }, [setIsCheckoutOpen]);

  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  // Automated Deep Link & Facebook/Social URL Product Resolver
  // Whenever `products` finishes loading or changes, if the URL
  // points to a specific product (/product/:slug, /p/:id, ?p=...),
  // seamlessly open that product modal/details page.
  // ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  const hasResolvedInitialUrlRef = useRef(false);

  useEffect(() => {
    if (!products || products.length === 0) return;
    if (hasResolvedInitialUrlRef.current) return;

    const targetIdOrSlug = getProductIdFromUrl();
    if (!targetIdOrSlug) {
      hasResolvedInitialUrlRef.current = true;
      return;
    }

    const isCheckout = new URLSearchParams(window.location.search).get("checkout") === "true";
    if (isCheckout) {
      hasResolvedInitialUrlRef.current = true;
      return;
    }

    const matched = findProductBySlugOrId(products, targetIdOrSlug);
    if (matched && !matched.deleted && (isAdmin || isMasterAdmin || matched.isPublished !== false)) {
      openProductDetails(matched);
    }
    hasResolvedInitialUrlRef.current = true;
  }, [products, openProductDetails, isAdmin, isMasterAdmin]);

  const handleApplyCoupon = async (itemsOverride?: any) => {
    const code = couponCode.trim().toUpperCase();
    if (!code) {
      toast.error("কুপন কোড লিখুন");
      return;
    }
    // Product coupons made in the admin panel (percentage off chosen products)
    const couponItems = Array.isArray(itemsOverride) ? itemsOverride : checkoutItems;
    // Asks the server about this one code (the list is not public); dev server: the old public list
    const matches = await lookupCoupon(code, siteConfig?.coupons || []);
    const found = checkCouponCode(matches, code, couponItems);
    const knownProductCode = matches.some((c: any) => String(c.code || "").toUpperCase() === code);
    if (found.coupon) {
      setAppliedProductCoupon(found.coupon);
      setCouponError("");
      setCouponCode("");
      toast.success(`${found.coupon.code}: ${couponLabel(found.coupon)} যোগ হয়েছে`);
      return;
    }
    if (knownProductCode || Array.isArray(itemsOverride)) {
      setCouponError(found.error);
      toast.error(found.error);
      return;
    }
    // Default to ISHOPBD5 if config not loaded
    const VALID_CODE = siteConfig?.couponCode || "ISHOPBD5";
    if (code === VALID_CODE) {
      setAppliedCoupon(VALID_CODE);
      setCouponError("");
      setCouponCode(""); 
      toast.success("Verification successful.");
    } else {
      setCouponError("এই কুপন কোডটি সঠিক নয়");
      setAppliedCoupon(null);
      toast.error("এই কুপন কোডটি সঠিক নয়");
    }
  };
  const handleWhatsAppOrder = () => {
    const whatsappNumber = siteConfig?.whatsappNumber || "8801777600844";
    const shopName = "i SHOP BD";
let message = `আসসালামু আলাইকুম, আমি ${shopName} থেকে এই পণ্যগুলো অর্ডার করতে চাই:\n\n`;
    
    checkoutItems.forEach((item, idx) => {
      message += `${idx + 1}. পণ্য: ${item.product.name}\n`;
      if (item.color && item.color !== "N/A") message += `   কালার: ${item.color}\n`;
      if (item.size && item.size !== "N/A") message += `   সাইজ: ${item.size}\n`;
      message += `   পরিমাণ: ${item.quantity}\n`;
      message += `   মূল্য: ৳${item.product.price * item.quantity}\n\n`;
    });
    const subtotal = checkoutItems.reduce((acc, curr) => acc + getProductPrice(curr.product, curr.quantity) * curr.quantity, 0);
    const waCoupon = currentCoupon(couponPool, appliedProductCoupon);
    const waCut = couponDiscount(checkoutItems, waCoupon, (it: any) => getProductPrice(it.product, it.quantity));
    const delivery = couponDeliveryCharge(getDeliveryCharge(checkoutItems, deliveryArea, appliedCoupon), waCoupon, checkoutItems);
    const total = subtotal + (appliedCoupon ? 0 : delivery) - waCut;
    message += `Subtotal: ৳${subtotal}\n`;
    message += `ডেলিভারি চার্জ: ৳${delivery}${appliedCoupon || delivery === 0 ? ' (ফ্রি)' : ''}\n`;
    if (waCoupon) message += `কুপন: ${waCoupon.code} (${couponLabel(waCoupon)})${waCut > 0 ? ` -৳${waCut}` : ''}\n`;
    message += `সর্বমোট: ৳${total}\n\n`;
    message += `
: ${window.location.origin}`;
    const encodedMessage = encodeURIComponent(message);
    try {
      trackContact("whatsapp", total);
    } catch {}
    window.open(`https://wa.me/${whatsappNumber}?text=${encodedMessage}`, "_blank");
  };
  const handleLandingCheckout = async (e: FormEvent) => {
    e.preventDefault();
    if (!landingProduct) return;
    if (isQuotaExceeded) {
      toast.error("Quota exceeded, orders are temporarily disabled.");
      return;
    }
    
    const phone = toLocalBdMobile(landingPhone);
    const name = landingName.trim();
    const address = landingAddress.trim();
    
    if (!name) {
      toast.error("Please enter your name.");
      return;
    }
    if (!phone) {
      toast.error(BD_PHONE_ERROR);
      return;
    }
    if (!landingDistrict) {
      toast.error("Please select your district.");
      return;
    }
    if (!landingThana) {
      toast.error("Please select your upazila/thana.");
      return;
    }
    if (!address) {
      toast.error("Please enter your complete address.");
      return;
    }
    if (!confirmAnotherOrder(phone)) return;
    setIsLandingSubmitting(true);
    if (!(await confirmCouponStillValid())) {
      setIsLandingSubmitting(false);
      return;
    }
    try {
      const orderId = "ORD-" + Date.now().toString().slice(-6) + Math.floor(100 + Math.random() * 900);
      const landingLine = [{ product: landingProduct, quantity: 1 }];
      // Partner products added for free delivery
      const landingPartners = landingPartnerLines.filter((l: any) => l?.product && l.product.id !== landingProduct.id);
      const landingAllLines = [...landingLine, ...landingPartners];
      const landingPartnerSubtotal = landingPartners.reduce((sum: number, l: any) => sum + getProductPrice(l.product, l.quantity || 1) * (l.quantity || 1), 0);
      const normalLandingDelivery = getDeliveryCharge(landingAllLines, landingArea, null);
      const lCfg = (landingProduct as any).landingConfig || {};
      const lPackages = lCfg.packages || [];
      let subtotal = lCfg.priceOverride ? Number(lCfg.priceOverride) : Number(landingProduct.price || 0);
      let pkgName = "";
      if (lPackages.length > 0) {
        const idx = landingPackageIndex < lPackages.length ? landingPackageIndex : 0;
        if (lPackages[idx] && lPackages[idx].price) {
          subtotal = Number(lPackages[idx].price);
          pkgName = ` (${lPackages[idx].weight})`;
        }
      }
      // Coupon (free delivery, a set delivery charge, percent or taka off), on this page's own price
      const landingCoupon = currentCoupon(couponPool, appliedProductCoupon);
      const landingCouponCut = couponDiscount(landingLine, landingCoupon, () => subtotal);
      const deliveryCharge = couponDeliveryCharge(normalLandingDelivery, landingCoupon, landingLine);
      const landingCouponUsed = Boolean(landingCoupon) && (landingCouponCut > 0 || deliveryCharge < normalLandingDelivery);
      const total = subtotal + landingPartnerSubtotal + deliveryCharge - landingCouponCut;
      const finalAddress = `${address}, ${landingThana}, ${landingDistrict}`;
      const orderData = {
        orderId,
        shortId: String(orderId).slice(-6).toUpperCase(),
        customerName: name,
        customerPhone: phone,
        address: finalAddress,
        paymentMethod: "cod",
        paymentStatus: "cod",
        paidAmount: 0,
        codAmount: total,
        deliveryCharge,
        deliveryArea: landingArea,
        subtotal: subtotal + landingPartnerSubtotal,
        total,
        ...(freeDeliveryOfferNote(landingAllLines) ? { freeDeliveryOffer: freeDeliveryOfferNote(landingAllLines) } : {}),
        ...(landingCouponUsed && landingCoupon ? { discount: landingCouponCut, couponCode: landingCoupon.code, couponPercent: landingCoupon.percent || 0, couponOffer: couponLabel(landingCoupon), couponDeliverySaving: normalLandingDelivery - deliveryCharge } : {}),
        status: "pending",
        createdAt: serverTimestamp(),
        date: new Date().toLocaleString("bn-BD"),
        items: [
          {
            product: {
              id: landingProduct.id,
              name: landingProduct.name + pkgName,
              smsName: (landingProduct.smsName || '').trim(),
              price: subtotal,
              image: orderImageRef(landingProduct.id, landingProduct.image)
            },
            smsName: (landingProduct.smsName || '').trim(),
            quantity: 1
          },
          ...landingPartners.map((l: any) => ({
            product: {
              id: l.product.id,
              name: l.product.name,
              smsName: (l.product.smsName || '').trim(),
              price: getProductPrice(l.product, l.quantity || 1),
              image: orderImageRef(l.product.id, l.product.image)
            },
            smsName: (l.product.smsName || '').trim(),
            quantity: l.quantity || 1,
            ...(l.color ? { color: l.color } : {}),
            ...(l.size ? { size: l.size } : {}),
            price: getProductPrice(l.product, l.quantity || 1),
          }))
        ],
        customerEmail: user?.email || "",
        district: landingDistrict,
        userId: user?.uid || "guest",
        attribution: getStoredAttribution(),
        trackingSignals: getOrderTrackingSignals(),
        purchaseTracked: false,
      };
      // The server checks the prices and saves it; the old direct save only if the server cannot be reached
      const savedLandingId = await placeOrderOnServer(null, orderData, () => user?.getIdToken?.() ?? Promise.resolve(null));
      const docRef = savedLandingId ? { id: savedLandingId } : await addDoc(collection(db, "orders"), orderData);
      notifyAdminsOnNewOrder(docRef.id, total);
      rememberPlacedOrder(phone, orderId);
      setAppliedProductCoupon(null);

      try {
        axios.post("/api/confirm-order", orderData).catch(() => {});
      } catch {}

      try {
        const landingItems = [
          {
            id: landingProduct.id,
            name: landingProduct.name + pkgName,
            price: subtotal,
            quantity: 1,
            category: landingProduct.category,
            brand: landingProduct.brand,
          },
          ...landingPartners.map((l: any) => ({
            id: l.product.id,
            name: l.product.name,
            price: getProductPrice(l.product, l.quantity || 1),
            quantity: l.quantity || 1,
            category: l.product.category,
            brand: l.product.brand,
          })),
        ];
        trackInitiateCheckout(landingItems, subtotal + landingPartnerSubtotal);

      } catch {}
      
      // Send automated confirmation SMS to customer's phone
      try {
        const smsLabel = (p: any) => {
          const direct = (p?.smsName || '').trim();
          if (direct) return direct;
          const full = (p?.name || '').trim();
          return full.length > 25 ? full.substring(0, 25) + '...' : full;
        };
        const productNames = [landingProduct, ...landingPartners.map((l: any) => l.product)].map(smsLabel).filter(Boolean).join(', ');
        const message = `প্রিয় গ্রাহক, আপনার অর্ডারটি সফল হয়েছে\n${productNames}\nঅর্ডার নাম্বার: #${String(orderId).slice(-6).toUpperCase()}\nমোট বিল: ৳${total}\nনতুন পণ্য অর্ডার করতে ভিজিট করুন: www.ishopbd.com ধন্যবাদ!`;
        fetch("/api/send-sms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone: phone, message }),
        }).catch(err => console.warn("Auto SMS failed:", err));
      } catch(e) {
        console.warn("SMS sending error:", e);
      }
      
      setCompletedOrderReceipt({
        ...orderData,
        id: docRef.id
      });
      try {
        const s1 = localStorage.getItem("ishopbd_session_id");
        const s2 = localStorage.getItem("ishopbd_inline_session_id");
        const s3 = localStorage.getItem("ishopbd_landing_session_id");
        if (s1) { deleteDoc(doc(db, "incomplete_orders", s1)).catch(() => {}); localStorage.removeItem("ishopbd_session_id"); }
        if (s2) { deleteDoc(doc(db, "incomplete_orders", s2)).catch(() => {}); localStorage.removeItem("ishopbd_inline_session_id"); }
        if (s3) { deleteDoc(doc(db, "incomplete_orders", s3)).catch(() => {}); localStorage.removeItem("ishopbd_landing_session_id"); }
        axios.post("/api/confirm-order", {
          customerName: name,
          customerPhone: phone,
          address: finalAddress,
          items: orderData.items,
          total: total,
          sessionId: s3 || s2 || s1,
        }).catch(() => {});
      } catch(e) {}
      window.history.pushState({ orderSuccess: true }, "", "/order-success");
      // Save phone profile in local storage for future autofills
      try {
        savePhoneProfile(phone, name, address, landingDistrict, landingThana, landingArea);
      } catch (e) {
        console.warn("Failed to save phone profile:", e);
      }
      setLandingName("");
      setLandingPhone("");
      setLandingAddress("");
      setLandingDistrict("");
      setLandingThana("");
      setLandingDistrictSearch("");
      setLandingThanaSearch("");
      setLandingPartnerLines([]);
      
      toast.success("Your order has been completed successfully!");
    } catch (err: any) {
      console.error("Landing page checkout failed", err);
      if (err instanceof OrderRejectedError) toast.error(err.message, { duration: 8000 });
      else toast.error("Problem completing order: " + (err.message || String(err)));
    } finally {
      setIsLandingSubmitting(false);
    }
  };
  const savePhoneProfile = (phone: string, name: string, address: string, district?: string, thana?: string, area?: string) => {
    if (!phone || phone.trim().length < 11) return;
    try {
      const saved = localStorage.getItem("ishopbd_saved_profiles");
      let profiles: any[] = saved ? JSON.parse(saved) : [];
      profiles = profiles.filter(p => p.phone !== phone.trim());
      profiles.unshift({
        phone: phone.trim(),
        name: name.trim(),
        address: address.trim(),
        district: district || "",
        thana: thana || "",
        area: area || "",
        timestamp: Date.now()
      });
      if (profiles.length > 10) profiles.pop();
      localStorage.setItem("ishopbd_saved_profiles", JSON.stringify(profiles));
      setSavedProfiles(profiles);
    } catch (err) {
      console.error("Error saving profile:", err);
    }
  };
  const selectSavedProfile = (profile: any, type: 'inline' | 'checkout' | 'landing') => {
    if (type === 'inline') {
      setInlineOrderPhone(typingBdPhone(profile.phone));
      if (profile.name) setInlineOrderName(profile.name);
      if (profile.district) setInlineOrderDistrict(profile.district);
      if (profile.thana) setInlineOrderThana(profile.thana);
      if (profile.address) setInlineOrderAddress(profile.address);
      if (profile.area) setInlineOrderArea(profile.area);
    } else if (type === 'checkout') {
      setCheckoutPhone(typingBdPhone(profile.phone));
      if (profile.name) setCheckoutName(profile.name);
      if (profile.address) setCheckoutAddress(profile.address);
      if (profile.area) setDeliveryArea(profile.area);
    } else {
      setLandingPhone(typingBdPhone(profile.phone));
      if (profile.name) setLandingName(profile.name);
      if (profile.district) setLandingDistrict(profile.district);
      if (profile.thana) setLandingThana(profile.thana);
      if (profile.address) setLandingAddress(profile.address);
      if (profile.area) setLandingArea(profile.area);
      setLandingPhoneFocused(false);
    }
  };
  const validateSelections = (): boolean => {
    if (!selectedProduct) return false;
    const hasColors = (selectedProduct.variants && selectedProduct.variants.length > 0 && 
      Array.from(new Set(selectedProduct.variants.map(v => v.name || ""))).filter(c => c !== "").length > 0) ||
      (selectedProduct.colors && selectedProduct.colors.length > 0);
    if (hasColors && !tempSelectedColor) {
      toast.error("Please select a color.");
      setColorValError(true);
      const colorElement = document.getElementById("color-selection-area");
      if (colorElement) {
        colorElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return false;
    }
    const availableVariants = selectedProduct.variants || [];
    const filteredByColor = tempSelectedColor 
      ? availableVariants.filter(v => (v.name || "").trim().toLowerCase() === tempSelectedColor.trim().toLowerCase())
      : availableVariants;
    
    const hasSizes = filteredByColor.some(v => v.size && v.size.trim() !== "");
    if (hasSizes && !tempSelectedSize) {
      toast.error("Please select a size.");
      setSizeValError(true);
      const sizeElement = document.getElementById("size-selection-area");
      if (sizeElement) {
        sizeElement.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return false;
    }
    return true;
  };
  const deleteOrder = async (orderOrId: any) => {
    const id = typeof orderOrId === "object" ? (orderOrId?.id || orderOrId?._id) : orderOrId;
    if (!id) return;
    const conf = window.confirm("আপনি কি নিশ্চিতভাবে এই অর্ডারটি রিসাইকেল বিনে পাঠাতে চান?");
    if (!conf) return;
    try {
      setOrderHistory((prev) => prev.map((o) => String(o.id) === String(id) ? { ...o, deleted: true, deletedAt: new Date().toISOString() } : o));
      await updateDoc(doc(db, "orders", String(id)), {
        deleted: true,
        deletedAt: new Date().toISOString()
      });
      toast.success("অর্ডারটি রিসাইকেল বিনে পাঠানো হয়েছে।");
    } catch (err: any) {
      alert("ডিলিট করতে সমস্যা হয়েছে: " + err.message);
    }
  };

  const restoreOrder = async (orderOrId: any) => {
    const id = typeof orderOrId === "object" ? (orderOrId?.id || orderOrId?._id) : orderOrId;
    if (!id) return;
    try {
      setOrderHistory((prev) => prev.map((o) => String(o.id) === String(id) ? { ...o, deleted: false, deletedAt: null } : o));
      await updateDoc(doc(db, "orders", String(id)), {
        deleted: false,
        deletedAt: null
      });
      toast.success("অর্ডারটি সফলভাবে পুনরুদ্ধার করা হয়েছে।");
    } catch (err: any) {
      alert("অর্ডার পুনরুদ্ধার করতে সমস্যা হয়েছে: " + err.message);
    }
  };

  const permanentDeleteOrder = async (orderOrId: any) => {
    const id = typeof orderOrId === "object" ? (orderOrId?.id || orderOrId?._id) : orderOrId;
    if (!id) return;
    const conf = window.confirm("আপনি কি নিশ্চিতভাবে এই অর্ডারটি চিরতরে ডিলিট করতে চান? এই কাজ আর ফেরত নেওয়া যাবে না।");
    if (!conf) return;
    try {
      // Give back any stock the order still holds and delete it, in one transaction.
      await reconcileOrderStock(db, String(id), {
        ledgerStartedAtMs: stockLedgerStartRef.current,
        release: true,
        deleteOrder: true,
      });
      setOrderHistory((prev) => prev.filter((o) => String(o.id) !== String(id)));
      toast.success("অর্ডারটি চিরতরে ডিলিট করা হয়েছে।");
    } catch (err: any) {
      alert("ডিলিট করতে সমস্যা হয়েছে: " + err.message);
    }
  };
  const deleteReview = async (productId: any, reviewId: any) => {
    if (!productId || !reviewId) return;
    if (window.confirm("আপনি কি নিশ্চিতভাবে এই রিভিউটি ডিলিট করতে চান?")) {
      try {
        await deleteDoc(doc(db, "products", String(productId), "reviews", String(reviewId)));
        setActiveReviews((prev) => prev.filter((r) => String(r.id) !== String(reviewId)));
        alert("রিভিউটি ডিলিট করা হয়েছে।");
      } catch (err: any) {
        alert("ডিলিট করতে সমস্যা হয়েছে: " + err.message);
      }
    }
  };
  const sendConfirmationSMS = async (order: any) => {
    if (!order.customerPhone) {
      toast.error("Please enter a coupon code!");
      return;
    }
    if (siteConfig?.isSmsConfirmEnabled === false) {
      toast.error("SMS সিস্টেম বন্ধ আছে। সেটিংস থেকে চেক করুন।");
      return;
    }
    const orderId = String(order.orderId || order.id).slice(-6).toUpperCase();
    
    let startPart = (siteConfig?.smsTemplateStart || '').trim() || 'প্রিয় গ্রাহক, আপনার অর্ডারটি অর্ডার হয়েছে?';
    const endPart = (siteConfig?.smsTemplateEnd || '').trim() || 'iShop BD ব্যবহার করুন জন্য ধন্যবাদ।';
    
    // Replace "" with actual name if available
    if (startPart.includes('') && order.customerName) {
      startPart = startPart.replace('', order.customerName);
    }
    // Format products
    let productDetails = '';
    if (order.items && order.items.length > 0) {
      productDetails = order.items.map((item: any) => {
        const directSms = (item.smsName || item.product?.smsName || '').trim();
        const name = directSms ? directSms : ((item.product?.name || item.name || 'Product').trim().length > 25 ? (item.product?.name || item.name || 'Product').trim().substring(0, 25) + '...' : (item.product?.name || item.name || 'Product').trim());
        const qty = item.quantity || 1;
        return `   ${name} (${qty} টি)`;
      }).join('\n');
    }
    const message = `${startPart}\nপণ্য:\n${productDetails}\nঅর্ডার নং: #${orderId}\nমোট বিল: ৳${order.total}\n${endPart}`;
    
    const toastId = toast.loading(`SMS পাঠানো হচ্ছে ${order.customerPhone} তে...`);
    try {
      const adminHeaders = await getAdminAuthHeaders(true);
      const response = await fetch("/api/send-sms", {
        method: "POST",
        headers: adminHeaders,
        body: JSON.stringify({
          phone: order.customerPhone,
          message: message,
        }),
      });
      const data = await response.json();
      if (data.success) {
        toast.success(`SMS সফলভাবে পাঠানো হয়েছে! (${order.customerPhone})`, { id: toastId });
      } else {
        toast.error("Please enter a valid number.");
        console.warn("SMS sending failed:", data);
      }
    } catch (error) {
      toast.error("SMS API-তে সংযোগ করা যাচ্ছে না।");
      console.error("Error calling SMS API:", error);
    }
  };
  const handleRequestRefund = async () => {
    if (!selectedOrderForRefund || !refundReason.trim()) return;
    if (isQuotaExceeded) {
      toast.error("Quota exceeded, cannot save data at the moment.");
      return;
    }
    setIsSubmittingRefund(true);
    try {
      const refundData = {
        orderId: selectedOrderForRefund.id,
        userId: user.uid,
        userName: userProfile?.displayName || user.email,
        userEmail: user.email,
        reason: refundReason,
        amount: selectedOrderForRefund.total,
        status: "pending",
        createdAt: new Date().toISOString(),
      };
      await addDoc(collection(db, "refund_requests"), refundData);
      
      alert("ইমেজ প্রয়োজন!");
      setSelectedOrderForRefund(null);
      setRefundReason("");
      setProfileTab("refunds");
    } catch (err) {
      console.error("Refund request error:", err);
      alert("রিফান্ড রিকোয়েস্ট পাঠাতে সমস্যা হয়েছে।");
    } finally {
      setIsSubmittingRefund(false);
    }
  };
  const handleApproveRefund = async (refund: any) => {
    if (!window.confirm("আপনি কি এই রিফান্ড রিকোয়েস্টটি অ্যাপ্রুভ করতে চান? এটি ইউজারের ব্যালেন্সে টাকা যোগ করে দেবে।")) return;
    try {
      const userRef = doc(db, "users", refund.userId);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) return;
      
      const currentBalance = userSnap.data().balance || 0;
      const newBalance = currentBalance + refund.amount;
      
      await updateDoc(userRef, { balance: newBalance });
      await updateDoc(doc(db, "refund_requests", refund.id), { status: "approved", updatedAt: new Date().toISOString() });
      
      const txRef = doc(collection(db, "transactions"));
      await setDoc(txRef, {
        userId: refund.userId,
        amount: refund.amount,
        type: "refund",
        description: `রিফান্ড অ্যাপ্রুভড (অর্ডার #${refund.orderId})`,
        createdAt: new Date().toISOString(),
      });
      
      alert("রিফান্ড সফলভাবে অ্যাপ্রুভ করা হয়েছে।");
    } catch (err) {
      console.error("Approve refund error:", err);
    }
  };
  
    
    const handlePrintInvoice = (order: any) => printOrderInvoice(order);
const handleSaveQuickEdit = async () => {
      if (!quickEditOrderId) return;
      try {
        const updated = orderHistory.map((o) =>
          o.id === quickEditOrderId ? { 
            ...o, 
            customerName: quickEditData.customerName, 
            customerPhone: quickEditData.customerPhone,
            address: quickEditData.address
          } : o
        );
        setOrderHistory(updated);
        try {
          localStorage.setItem("ishopbd_orders", JSON.stringify(updated));
        } catch (e) {
          console.warn("Failed to save orders to localStorage:", e);
        }
        
        const orderRef = doc(db, "orders", quickEditOrderId);
        const orderSnap = await getDoc(orderRef);
        if (orderSnap.exists()) {
          await updateDoc(orderRef, {
            customerName: quickEditData.customerName,
            customerPhone: quickEditData.customerPhone,
            address: quickEditData.address
          });
        }
        toast.success("Order info updated!");
        setQuickEditOrderId(null);
      } catch (err) {
        console.error("Quick edit error:", err);
        toast.error("Failed to update info");
      }
    };
    const handleCompleteIncompleteOrder = async (
      incompleteOrder: any,
      payload: CompleteIncompleteOrderPayload,
    ) => {
      const orderId = Date.now().toString();
      const shortId = String(orderId).slice(-6).toUpperCase();
      const isAdminCreated = Boolean(incompleteOrder?.__createdByAdmin);
      const isPreOrder = payload.items.some((item) => Boolean(item.isComingSoon || item.product?.isComingSoon));
      const newOrder: any = {
        orderId,
        shortId,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        address: payload.address,
        deliveryArea: payload.deliveryArea,
        deliveryCharge: payload.deliveryCharge,
        discount: payload.discount,
        subtotal: payload.subtotal,
        total: payload.total,
        // bKash / Nagad chosen here means the customer has already paid.
        paymentStatus: payload.paymentMethod === "cod" ? "cod" : "paid",
        paidAmount: payload.paymentMethod === "cod" ? 0 : payload.total,
        paidVia: payload.paymentMethod === "cod" ? null : payload.paymentMethod,
        codAmount: payload.paymentMethod === "cod" ? payload.total : 0,
        paymentMethod: payload.paymentMethod,
        transId: payload.paymentMethod !== "cod" ? (payload.transId || "N/A") : "N/A",
        note: payload.note,
        isPreOrder,
        items: payload.items.map((item) => {
          const currentProd = products.find((p) => p.id === item.productId) || item.product;
          const directSmsName = String(item.smsName || currentProd?.smsName || "").trim();
          return {
            product: {
              id: item.productId || currentProd?.id || `custom_${orderId}`,
              name: item.name,
              smsName: directSmsName,
              price: item.unitPrice,
              buyingPrice: item.buyingPrice || currentProd?.buyingPrice || 0,
              // Photo link and option names only: inline photo data would exceed Firestore's 1 MB limit.
              image: orderImageRef(item.productId || currentProd?.id, item.image || currentProd?.image),
              ...slimColorsSizes(currentProd),
              variants: slimVariants(currentProd?.variants),
              isComingSoon: Boolean(item.isComingSoon || currentProd?.isComingSoon),
            },
            smsName: directSmsName,
            price: item.unitPrice,
            quantity: item.quantity,
            color: item.color ? item.color : undefined,
            size: item.size ? item.size : undefined,
          };
        }),
        date: new Date().toLocaleString("bn-BD"),
        status: payload.status || "pending",
        createdAt: serverTimestamp(),
        customerEmail: incompleteOrder?.customerEmail || incompleteOrder?.email || "",
        district: payload.district || incompleteOrder?.district || "",
        userId: incompleteOrder?.userId || "guest",
        // Orders taken by phone from the admin panel are marked so they can be told apart.
        source: isAdminCreated ? "admin_phone_order" : "incomplete_order_recovered",
        orderType: isAdminCreated ? "phone_order" : undefined,
        createdByAdmin: isAdminCreated ? (user?.email || user?.uid || "admin") : undefined,
        orderReference: isAdminCreated ? payload.orderReference || null : null,
        recoveredFromIncompleteId: isAdminCreated ? null : incompleteOrder?.id || null,
        attribution: isAdminCreated ? null : incompleteOrder?.attribution || null,
        purchaseTracked: payload.status === "confirmed",
      };

      // Stock is taken by the stock ledger as soon as the order appears in the admin list.
      if (approxDocBytes(newOrder) > ORDER_DOC_SAFE_BYTES) {
        throw new Error("অর্ডারটি অনেক বড় হয়ে গেছে। পণ্য কয়েকটি আলাদা অর্ডারে ভাগ করে দিন।");
      }
      await setDoc(doc(db, "orders", orderId), newOrder);

      if (incompleteOrder?.id && !isAdminCreated) {
        // The customer has ordered: the draft goes for good (no reminder can follow)
        await deleteIncomplete(incompleteOrder.id).catch(() => {});
        setIncompleteOrders((prev) => prev.filter((item) => item.id !== incompleteOrder.id));
      }

      const localOrder = {
        ...newOrder,
        id: orderId,
        createdAt: new Date().toISOString(),
      };
      const updatedHistory = [localOrder, ...orderHistory];
      setOrderHistory(updatedHistory);
      try {
        localStorage.setItem("ishopbd_orders", JSON.stringify(updatedHistory));
      } catch (e) {
        console.warn("Failed to save orders to localStorage:", e);
      }

      try {
        axios.post("/api/confirm-order", newOrder).catch(() => {});
      } catch {}

      if (payload.status === "confirmed") {
        try {
          trackConfirmedOrderPurchase({
            orderId,
            total: newOrder.total,
            items: newOrder.items,
            customerName: newOrder.customerName,
            customerPhone: newOrder.customerPhone,
            customerEmail: newOrder.customerEmail,
            district: newOrder.district,
            deliveryArea: newOrder.deliveryArea,
            userId: newOrder.userId,
          });
        } catch {}
      }

      if (payload.sendSms && newOrder.customerPhone) {
        try {
          const productNames = newOrder.items
            .map((i: any) => {
              const directSms = (i.smsName || i.product?.smsName || "").trim();
              if (directSms) return directSms;
              const fallback = (i.product?.name || i.name || "").trim();
              return fallback.length > 25 ? fallback.substring(0, 25) + "..." : fallback;
            })
            .filter(Boolean)
            .join(", ");
          const message = `প্রিয় গ্রাহক, আপনার অর্ডারটি সফল হয়েছে
${productNames}
অর্ডার নাম্বার: #${shortId}
মোট বিল: ৳${newOrder.total}
নতুন পণ্য অর্ডার করতে ভিজিট করুন: www.ishopbd.com ধন্যবাদ!`;
          fetch("/api/send-sms", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ phone: newOrder.customerPhone, message }),
          }).catch(() => {});
        } catch {}
      }

      toast.success(`অর্ডার #${shortId} সফলভাবে প্লেস হয়েছে!`);
    };
    const handleUpdateOrderStatus = async (
    orderId: string,
    newStatus: string,
  ) => {
    if (isQuotaExceeded) return;
    // A website order whose prices do not add up is not confirmed or shipped without a second look
    if (["confirmed", "processing", "shipped"].includes(newStatus) && !confirmMispricedOrder(orderHistory.find((o) => o.id === orderId))) return;
    try {
      const isCancelledOrReturned = newStatus === "cancelled" || newStatus === "returned";
        const updated = orderHistory.map((o) =>
          o.id === orderId ? { 
            ...o, 
            status: newStatus, 
            isPreOrder: newStatus === "confirmed" ? false : o.isPreOrder,
            ...(isCancelledOrReturned && { paymentMethod: "N/A" })
          } : o,
        );
      setOrderHistory(updated);
      try {
        localStorage.setItem("ishopbd_orders", JSON.stringify(updated));
      } catch (e) {
        console.warn("Failed to save orders to localStorage:", e);
      }
      // Firestore Update
      const orderRef = doc(db, "orders", orderId);
      const orderSnap = await getDoc(orderRef);
      if (orderSnap.exists()) {
        const updateData: any = { status: newStatus };
          if (newStatus === "confirmed") {
            updateData.isPreOrder = false;
          }
          if (newStatus === "cancelled" || newStatus === "returned") {
            updateData.paymentMethod = "N/A";
          }
          const orderData = orderSnap.data();
          const shouldTrackConfirmedPurchase =
            newStatus === "confirmed" &&
            !orderData?.purchaseTracked &&
            !orderData?.isOffline;
          if (shouldTrackConfirmedPurchase) {
            updateData.purchaseTracked = true;
            updateData.purchaseTrackedAt = serverTimestamp();
          }
          await updateDoc(orderRef, updateData);
        if (shouldTrackConfirmedPurchase && orderData) {
          try {
            trackConfirmedOrderPurchase({
              orderId: orderData.orderId || orderId,
              total: orderData.total,
              items: orderData.items,
              customerName: orderData.customerName,
              customerPhone: orderData.customerPhone,
              customerEmail: orderData.customerEmail,
              district: orderData.district,
              deliveryArea: orderData.deliveryArea,
              userId: orderData.userId,
              attribution: orderData.attribution,
              trackingSignals: orderData.trackingSignals,
            });
          } catch {}
        }
        const statusTextMapEn: Record<string, string> = {
          pending: "Pending",
          confirmed: "Confirmed",
          processing: "Processing",
          shipped: "In Transit",
          delivered: "Delivered",
          cancelled: "Cancelled",
          returned: "Returned"
        };
        const statusEn = statusTextMapEn[newStatus.toLowerCase()] || newStatus;

        if (orderData && orderData.userId && orderData.userId !== "guest") {
          try {
            const isConfirming = newStatus === "confirmed";
            const wasAlreadyConfirmed = !!orderData.confirmedNotifSent;

            // Only mark confirmedNotifSent once
            if (isConfirming && !wasAlreadyConfirmed) {
              await updateDoc(orderRef, { confirmedNotifSent: true, confirmedAt: serverTimestamp() });
            }

            // Always update the single notification document for this order so no duplicate cards accumulate
            const notifDocRef = doc(db, "notifications", `order_${orderId}`);
            await setDoc(notifDocRef, {
              title: `Order ${statusEn} (#${orderId})`,
              message: `Dear ${orderData.customerName || 'Customer'}, your order (#${orderId}) is ${statusEn.toLowerCase()}. Total Bill: ৳${orderData.total}.`,
              link: `order:${orderId}`,
              orderId: orderId,
              status: newStatus,
              userId: orderData.userId,
              userEmail: orderData.customerEmail || "",
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
              sender: "system",
              type: "direct"
            }, { merge: true });
          } catch (err) {
            console.error("Failed to send/update in-app notification:", err);
          }

          sendPushToUser(
            orderData.userId, 
            `Order Update (#${orderId})`, 
            `Your order status: ${statusEn}`, 
            `order:${orderId}`
          );
        }
        if (newStatus === "returned" && orderData.userId && orderData.paymentMethod !== "cod") {
            const userRef = doc(db, "users", orderData.userId);
            const userSnap = await getDoc(userRef);
            if (userSnap.exists()) {
                const currentBalance = userSnap.data().balance || 0;
                const refundAmount = orderData.total;
                await updateDoc(userRef, { balance: currentBalance + refundAmount });
                await setDoc(doc(collection(db, "transactions")), {
                    userId: orderData.userId,
                    amount: refundAmount,
                    type: "refund",
                    description: `রিফান্ড (অর্ডার #${orderId})`,
                    createdAt: new Date().toISOString(),
                });
            }
        }
      }
    } catch (err: any) {
      console.error("Status update failed", err);
      alert("ডাটাবেস আপডেট ফেইল করেছে: " + (err.message || String(err)));
    }
  };
  // Payment: a plain method string (old callers) or { state, via, paidAmount, transId }.
  const handleUpdatePaymentMethod = async (
    orderId: string,
    change: string | PaymentUpdate,
  ) => {
    if (isQuotaExceeded) return;
    const current = orderHistory.find((o) => o.id === orderId);
    const fields: Record<string, any> =
      typeof change === "string" ? { paymentMethod: change } : paymentFields(current || {}, change);
    // Show the change at once (Firestore keeps the write queued if the connection is slow).
    const before = current ? { ...current } : null;
    const apply = (patch: Record<string, any>) => {
      setOrderHistory((prev) => {
        const next = prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o));
        try {
          localStorage.setItem("ishopbd_orders", JSON.stringify(next));
        } catch (e) {
          console.warn("Failed to save orders to localStorage:", e);
        }
        return next;
      });
      setSelectedOrderForDetails((prev: any) => (prev && prev.id === orderId ? { ...prev, ...patch } : prev));
    };
    apply(fields);
    try {
      await updateDoc(doc(db, "orders", orderId), fields);
      toast.success("পেমেন্ট সেভ হয়েছে");
    } catch (err) {
      console.error("Failed to update payment", err);
      if (before) apply(Object.fromEntries(Object.keys(fields).map((k) => [k, before[k] ?? null])));
      toast.error("পেমেন্ট সেভ করা যায়নি। আবার চেষ্টা করুন।");
    }
  };
  const [isSyncingCourier, setIsSyncingCourier] = useState(false);
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);

  const syncAllCourierStatuses = async (force = false) => {
    if (isSyncingCourier) return;
    setIsSyncingCourier(true);
    try {
      const headers = await getAdminAuthHeaders(true);
      const res = await fetch("/api/admin/courier/sync-all", {
        method: "POST",
        headers,
        body: JSON.stringify({ force, limit: 60 }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const s = data.summary || { total: 0, synced: 0, updated: 0, failed: 0 };
        const firstErr = Array.isArray(data.results) ? (data.results.find((r: any) => r?.status === "ERROR")?.error || "") : "";
        if (s.total === 0) {
          toast("সিঙ্ক করার মতো কোনো অ্যাক্টিভ কুরিয়ার অর্ডার পাওয়া যায়নি।", { icon: "📦" });
        } else if (s.failed > 0 && s.synced === 0) {
          toast.error(`কুরিয়ার সিঙ্ক ব্যর্থ (${s.failed}টি): ${firstErr || "Steadfast/Pathao API Key বা Tracking ID যাচাই করুন"}`);
        } else {
          toast.success(`কুরিয়ার সিঙ্ক সম্পন্ন! চেক: ${s.total}, আপডেট: ${s.updated}${s.failed > 0 ? `, ব্যর্থ: ${s.failed}` : ""}`);
        }
      } else {
        toast.error(data.message || data.error || "কুরিয়ার স্ট্যাটাস সিঙ্ক করা যায়নি");
      }
    } catch (err: any) {
      toast.error("কুরিয়ার সিঙ্ক ত্রুটি: " + (err.message || String(err)));
    } finally {
      setIsSyncingCourier(false);
    }
  };

  const syncSingleCourierStatus = async (orderId: string) => {
    if (!orderId) return;
    setSyncingOrderId(orderId);
    try {
      const headers = await getAdminAuthHeaders(true);
      const res = await fetch(`/api/admin/courier/sync/${encodeURIComponent(orderId)}`, {
        method: "POST",
        headers,
      });
      const data = await res.json();
      if (res.ok && data.success && data.syncResult) {
        const sr = data.syncResult;
        toast.success(`অর্ডার #${String(orderId).slice(-6).toUpperCase()}: ${sr.courierLabel} (${sr.newOrderStatus})`);
        if (selectedOrderForDetails?.id === orderId) {
          setSelectedOrderForDetails((prev: any) =>
            prev
              ? {
                  ...prev,
                  courierStatus: sr.rawCourierStatus,
                  courierStatusLabel: sr.courierLabel,
                  courierLastSyncedAt: sr.syncedAt,
                  ...(sr.trackingMessage ? { courierTrackingMessage: sr.trackingMessage } : {}),
                  ...(sr.hubName ? { courierHub: sr.hubName } : {}),
                  ...(Array.isArray(sr.courierHistory) ? { courierHistory: sr.courierHistory } : {}),
                  status: sr.newOrderStatus,
                  ...(sr.service?.toLowerCase().includes("pathao")
                    ? { pathaoStatus: sr.rawCourierStatus }
                    : { steadfastStatus: sr.rawCourierStatus }),
                }
              : prev
          );
        }
      } else {
        toast.error(data.error || "স্ট্যাটাস সিঙ্ক করা যায়নি");
      }
    } catch (err: any) {
      toast.error("কুরিয়ার সিঙ্ক ত্রুটি: " + (err.message || String(err)));
    } finally {
      setSyncingOrderId(null);
    }
  };

  const sendToCourier = (order: any) => {
    if (!confirmMispricedOrder(order)) return;
    setCourierSelection({
      order,
      service: "Steadfast",
      trackingId: "",
      codAmount: order.codAmount !== undefined ? order.codAmount : order.total
    });
    setIsCourierModalOpen(true);
  };
  const handleConfirmCourier = async () => {
    const { order, service, trackingId, codAmount } = courierSelection;
    if (!order) return;
    try {
      const finalCodAmount = codAmount !== undefined ? codAmount : (order.codAmount !== undefined ? order.codAmount : order.total);
      if (service === "Steadfast" && !trackingId) {
        if (!adminKeys?.steadfastApiKey || !adminKeys?.steadfastSecretKey) {
          toast.error("Steadfast API Key missing in Settings!");
          return;
        }
        toast.loading("Steadfast এ অর্ডার এন্ট্রি করা হচ্ছে...");
        const headers = await getAdminAuthHeaders(true);
        const items = Array.isArray(order?.items) ? order.items : [];
        const itemSummary = items.map((it: any) => {
          const name = it?.product?.name || it?.name || "Item";
          const color = it?.color && it.color !== 'N/A' ? it.color : '';
          const size = it?.size && it.size !== 'N/A' ? it.size : '';
          const variantParts = [color, size].filter(Boolean).join('/');
          const variantStr = variantParts ? ` (${variantParts})` : '';
          return `${name}${variantStr} x${it.quantity || 1}`;
        }).join(", ");
        const note = itemSummary ? `${itemSummary} | #${String(order?.displayId || order?.id || '').slice(-6)}` : `Invoice: #${order?.id}`;

        const response = await fetch("/api/courier/steadfast/bulk", {
          method: "POST",
          headers,
          body: JSON.stringify({
            apiKey: adminKeys?.steadfastApiKey || "",
            secretKey: adminKeys?.steadfastSecretKey || "",
            orders: [{
              id: order.id,
              invoice: order.id,
              recipient_name: order.customerName,
              recipient_phone: order.customerPhone,
              recipient_address: order.address,
              cod_amount: finalCodAmount,
              note: note
            }]
          })
        });
        const data = await response.json();
        toast.dismiss();
        
        if (data.success && data.processedOrders && data.processedOrders[0].success) {
           const result = data.processedOrders[0];
           await updateDoc(doc(db, "orders", order.id), {
             status: "shipped",
             courierTrackingId: result.trackingId,
             trackingId: result.trackingId,
             ...(result.consignmentId ? { courierConsignmentId: result.consignmentId } : {}),
             courierName: "Steadfast",
             courierStatus: "in_review",
             steadfastStatus: "in_review",
             courierStatusNormalized: "booked",
             courierStatusLabel: "In Review (Booked)",
             courierTrackingMessage: "Parcel booked with Steadfast courier",
             courierHistory: [{
               status: "in_review",
               label: "In Review (Booked)",
               category: "booked",
               message: "Parcel booked with Steadfast courier",
               source: "ADMIN_BOOKING",
               timestamp: new Date().toISOString(),
             }],
             couriers: {
               service: "Steadfast",
               trackingId: result.trackingId,
               ...(result.consignmentId ? { consignmentId: result.consignmentId } : {}),
             },
             codAmount: finalCodAmount,
             updatedAt: serverTimestamp(),
           });
           if (order.userId) {
             sendPushToUser(order.userId, "অর্ডার আপডেট", "আপনার অর্ডারটি কুরিয়ারে পাঠানো হয়েছে (Steadfast)", "/profile");
           }
           toast.success("Successfully sent to Steadfast!");
           setIsCourierModalOpen(false);
           return;
        } else {
           toast.error(data.error || "Steadfast এ পাঠাতে ব্যর্থ হয়েছে!");
           return;
        }
      }
      const text = `{t("অর্ডার ID", "Order ID")}: #${order.id}\nনাম: ${order.customerName}\nফোন: ${order.customerPhone}\nঠিকানা: ${order.address}\nটোটাল: ৳${order.total}\nক্যাশ কালেকশন: ৳${finalCodAmount}`;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(text).catch(() => {});
        }
      } catch (clipErr) {
        console.warn("Clipboard copy failed:", clipErr);
      }
      await updateDoc(doc(db, "orders", order.id), {
        status: "shipped",
        courierName: service,
        trackingId: trackingId,
        courierTrackingId: trackingId,
        courierStatus: "in_review",
        courierStatusNormalized: "booked",
        courierStatusLabel: "In Review (Booked)",
        courierTrackingMessage: `Dispatched via ${service}${trackingId ? ` (${trackingId})` : ""}`,
        courierHistory: [{
          status: "in_review",
          label: "In Review (Booked)",
          category: "booked",
          message: `Dispatched via ${service}${trackingId ? ` (${trackingId})` : ""}`,
          source: "ADMIN_DISPATCH",
          timestamp: new Date().toISOString(),
        }],
        couriers: {
          service,
          trackingId,
        },
        codAmount: finalCodAmount,
        updatedAt: serverTimestamp(),
      });
      if (order.userId) {
        sendPushToUser(order.userId, "অর্ডার আপডেট", "আপনার অর্ডারের বর্তমান স্ট্যাটাস: shipped (কুরিয়ারে পাঠানো হয়েছে)", "/profile");
      }
      toast.success(`অর্ডার #${order.id} কুরিয়ারে আপডেট হয়েছে!`);
      setIsCourierModalOpen(false);
    } catch (err: any) {
      toast.dismiss();
      setIsCourierModalOpen(false);
      toast.error("কুরিয়ার এন্ট্রিতে সমস্যা হয়েছে: " + (err.message || String(err)));
      console.error("Courier update failed", err);
    }
  };
  
  const exportOrdersToCSV = (filterType: "daily" | "weekly" | "monthly" | "all") => {
    if (orderHistory.length === 0) return;
    
    downloadOrdersCSV(orderHistory, filterType);
  };
  useEffect(() => {
    if (heroBanners.length <= 1 || isBannerHovered) return;
    const timer = setInterval(() => {
      setBannerDirection(1);
      setCurrentBanner((prev) => (prev + 1) % heroBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [heroBanners.length, isBannerHovered]);
  const campaignParam = urlParams.get("campaign") || (typeof window !== "undefined" && window.location.pathname.startsWith("/campaign/") ? window.location.pathname.replace(/^\/campaign\//, "").split("/")[0] : null);
  const isCampaignLoading = !!campaignParam && !activeCampaign && campaigns.length === 0;
  if (landingProduct) {
    return (
      <React.Suspense
        fallback={
          <div className="min-h-screen bg-cream flex items-center justify-center">
            <Loader2 className="animate-spin text-primary" size={32} />
          </div>
        }
      >
        <LandingPageView
          landingProduct={landingProduct}
          landingPackageIndex={landingPackageIndex}
          setLandingPackageIndex={setLandingPackageIndex}
          getDeliveryCharge={getDeliveryCharge}
          landingArea={landingArea}
          setLandingArea={setLandingArea}
          handleLandingCheckout={handleLandingCheckout}
          landingPhone={landingPhone}
          setLandingPhone={setLandingPhone}
          landingPhoneFocused={landingPhoneFocused}
          setLandingPhoneFocused={setLandingPhoneFocused}
          savedProfiles={savedProfiles}
          selectSavedProfile={selectSavedProfile}
          landingName={landingName}
          setLandingName={setLandingName}
          isLandingDistrictOpen={isLandingDistrictOpen}
          setIsLandingDistrictOpen={setIsLandingDistrictOpen}
          landingDistrictSearch={landingDistrictSearch}
          setLandingDistrictSearch={setLandingDistrictSearch}
          landingDistrict={landingDistrict}
          setLandingDistrict={setLandingDistrict}
          landingThana={landingThana}
          setLandingThana={setLandingThana}
          isLandingThanaOpen={isLandingThanaOpen}
          setIsLandingThanaOpen={setIsLandingThanaOpen}
          landingThanaSearch={landingThanaSearch}
          setLandingThanaSearch={setLandingThanaSearch}
          landingAddress={landingAddress}
          setLandingAddress={setLandingAddress}
          isLandingSubmitting={isLandingSubmitting}
          completedOrderReceipt={completedOrderReceipt}
          setCompletedOrderReceipt={setCompletedOrderReceipt}
          receiptRef={receiptRef}
          handleDownloadReceipt={handleDownloadReceipt}
          isDownloadingReceipt={isDownloadingReceipt}
          coupon={{ coupons: couponPool, applied: appliedProductCoupon, code: couponCode, setCode: setCouponCode, error: couponError, apply: (items: any[]) => handleApplyCoupon(items), remove: () => setAppliedProductCoupon(null) }}
          getProductPrice={getProductPrice}
          partner={{ lines: landingPartnerLines, add: (pp: any, c?: string, sz?: string) => setLandingPartnerLines((prev) => prev.some((l: any) => l.product?.id === pp.id) ? prev : [...prev, { product: pp, quantity: 1, color: c, size: sz }]), remove: (id: string) => setLandingPartnerLines((prev) => prev.filter((l: any) => l.product?.id !== id)) }}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden relative pb-16 md:pb-0">
      <React.Suspense fallback={null}>
      <Toaster position="top-right" reverseOrder={false} />
      {/* Bulk Action Floating Bar */}
      <AnimatePresence>
        {selectedOrderIds.length > 0 && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] bg-white shadow-2xl rounded-2xl border border-gray-200 p-4 flex items-center gap-6"
          >
            <div className="flex items-center gap-2">
              <span className="bg-primary text-white w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">
                {selectedOrderIds.length}
              </span>
              <span className="text-sm font-bold text-gray-600 hidden sm:inline-block">অর্ডার সিলেক্ট করা হয়েছে</span>
            </div>
            
            <div className="flex items-center gap-3">
              <button 
                onClick={handleBulkSendToSteadfast}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 flex items-center gap-2"
              >
                <Package size={16} />
                <span className="hidden sm:inline">Steadfast</span>
              </button>
              
              <select
                onChange={async (e) => {
                  const newStatus = e.target.value;
                  if (!newStatus) return;
                  
                  const promises = selectedOrderIds.map(id => {
                    return handleUpdateOrderStatus(id, newStatus);
                  });
                  
                  toast.promise(Promise.all(promises), {
                    loading: 'স্ট্যাটাস আপডেট হচ্ছে...',
                    success: `${selectedOrderIds.length} টি অর্ডারের স্ট্যাটাস আপডেট হয়েছে!`,
                    error: 'আপডেট করতে সমস্যা হয়েছে!'
                  });
                  
                  setSelectedOrderIds([]);
                  e.target.value = "";
                }}
                className="bg-secondary text-white px-3 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all outline-none cursor-pointer"
              >
                <option value="">স্ট্যাটাস...</option>
                <option value="pending">পেন্ডিং</option>
                <option value="confirmed">কনফার্মড</option>
                <option value="shipped">শিফট</option>
                <option value="delivered">ডেলিভারড</option>
                <option value="cancelled">ক্যান্সেল</option>
              </select>
              <button
                type="button"
                onClick={handleBulkPrintStickers}
                className="bg-gray-900 hover:bg-black text-white px-4 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
              >
                <Printer size={16} />
                <span className="hidden sm:inline">স্টিকার প্রিন্ট</span>
              </button>
              
              <button
                type="button"
                onClick={async () => {
                  const ids = [...selectedOrderIds];
                  if (!window.confirm(`${ids.length}টি অর্ডার রিসাইকেল বিনে পাঠাবেন? পরে Recycle Bin থেকে ফেরত আনা যাবে।`)) return;
                  const at = new Date().toISOString();
                  setOrderHistory((prev) => prev.map((o) => (ids.includes(o.id) ? { ...o, deleted: true, deletedAt: at } : o)));
                  setSelectedOrderIds([]);
                  const results = await Promise.allSettled(ids.map((id) => updateDoc(doc(db, "orders", String(id)), { deleted: true, deletedAt: at })));
                  const failed = results.filter((r) => r.status === "rejected").length;
                  if (failed) toast.error(`${failed}টি অর্ডার সরানো যায়নি, আবার চেষ্টা করুন।`);
                  else toast.success(`${ids.length}টি অর্ডার রিসাইকেল বিনে পাঠানো হয়েছে।`);
                }}
                className="bg-red-50 text-red-600 border border-red-200 px-4 py-2.5 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                title="বাছাই করা অর্ডার রিসাইকেল বিনে পাঠান"
              >
                <Trash2 size={16} />
                <span className="hidden sm:inline">রিসাইকেল বিন</span>
              </button>
              <button 
                onClick={() => setSelectedOrderIds([])}
                className="p-2.5 bg-gray-100 text-gray-500 hover:bg-gray-200 rounded-xl transition-all"
              >
                <X size={18} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Global Quota Error Alert */}
      {isQuotaExceeded && (
        <motion.div 
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          className="bg-red-600 text-white text-center py-2.5 px-4 text-[10px] md:text-xs font-black z-[1000] flex flex-col items-center justify-center gap-1 relative"
        >
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="animate-pulse" />
            <span className="uppercase">লিমিটেড মোড অ্যাক্টিভেটেড (Quota Exceeded)</span>
          </div>
<p className="opacity-90 max-w-xl">অ্যাডমিন প্যানেল থেকে নতুন প্রোডাক্ট বা অফার আপডেট করুন। সকল গ্রাহক পেজ থেকে সহজেই তথ্য দেখতে পারবেন।</p>
        </motion.div>
      )}
      {/* 1. Header */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-line transition-all duration-300">
        <div className="container mx-auto px-4 py-3 flex items-center justify-between gap-4">
          {/* Brand Logo */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className="cursor-pointer transition-transform hover:scale-105"
              onClick={() => {
                setIsProductDetailsOpen(false);
                setSelectedProduct(null);
                setIsAdminOpen(false);
                setActiveCampaign(null);
                setSelectedCategory("all");
                setSelectedSubcategory("all");
                setSearchInput("");
                setSearchQuery("");
                setIsChatOpen(false);
                setIsProfileOpen(false);
                setIsCheckoutOpen(false);
                setIsNotifOpen(false);
                setCurrentPage(1);
                window.history.pushState({}, "", "/");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              title="i SHOP BD Home"
            >
              <img src="/logo.png" alt="i SHOP BD Logo" className="h-9 md:h-11 object-contain" />
            </div>
          </div>
          {/* Search Bar - Desktop */}
          <div className="flex-1 max-w-2xl relative hidden md:block">
            <form onSubmit={(e) => e.preventDefault()} autoComplete="off" className="relative flex items-center bg-cream border border-gray-200 focus-within:ring-2 focus-within:ring-primary focus-within:border-primary rounded-full overflow-hidden transition-all">
              <input
                type="text"
                name="ishopbd_product_search_query"
                id="desktop-search-input"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={t("আপনার কাঙ্ক্ষিত পণ্য খুঁজুন...", "Search your desired products...")}
                className="w-full bg-transparent border-none py-2.5 pl-6 pr-24 outline-none text-sm text-secondary font-sans"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              {siteConfig?.isAiEnabled && adminKeys?.geminiApiKey && (
                <button
                  type="button"
                  onClick={() => triggerImageSearch()}
                  className="absolute right-14 top-0 bottom-0 px-2 text-gray-400 hover:text-primary transition-all flex items-center justify-center"
                  title="Search with Image (AI)"
                >
                  <Camera size={18} />
                </button>
              )}
              <button className="cursor-pointer absolute right-0 top-0 bottom-0 px-6 bg-secondary text-white hover:bg-navy transition-all active:scale-95 flex items-center justify-center">
                <Search size={18} />
              </button>
            </form>
            {isAiSearching && (
              <div className="absolute right-24 top-1/2 -translate-y-1/2 flex items-center gap-1 bg-secondary/5 px-2 py-0.5 rounded-full z-10 border border-secondary/10 animate-pulse">
                <div className="w-1.5 h-1.5 bg-secondary rounded-full animate-bounce" />
                <span className="text-[8px] font-bold text-secondary">AI Searching...</span>
              </div>
            )}


            {/* Desktop Search Preview Dropdown */}
            {liveSearchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-[100] max-h-[350px] overflow-y-auto">
                <div className="p-3 bg-gray-50/50 border-b border-gray-100 flex justify-between items-center">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Search Results ({liveSearchResults.length})</span>
                  <button onMouseDown={() => setSearchInput("")} className="text-[10px] font-black text-primary hover:underline">Clear</button>
                </div>
                <div className="divide-y divide-gray-50">
                  {liveSearchResults.map((prod) => (
                    <div
                      key={prod.id}
                      onMouseDown={() => {
                        setSelectedProduct(prod);
                        setIsProductDetailsOpen(true);
                        setSearchInput("");
                      }}
                      className="p-3 hover:bg-gray-50 transition-all cursor-pointer flex items-center gap-3"
                    >
                      <img src={prod.image || "/logo.png"} alt={prod.name} className="w-10 h-10 object-cover rounded-lg border border-gray-100" />
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-black text-secondary truncate">{prod.name}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs font-extrabold text-primary">৳{getProductPrice(prod, 1)}</span>
                          {prod.oldPrice && (
                            <span className="text-[10px] text-gray-400 line-through">৳{prod.oldPrice}</span>
                          )}
                          {prod.stock <= 0 ? (
                            <span className="text-[8px] bg-red-100 text-red-600 font-bold px-1.5 py-0.2 rounded">Out of Stock</span>
                          ) : prod.isComingSoon ? (
                            <span className="text-[8px] bg-amber-100 text-amber-600 font-bold px-1.5 py-0.2 rounded">Pre-Order</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          {/* Icons */}
          <div className="flex items-center gap-3 md:gap-4 text-secondary">
            {isAdmin && (
              <button
                onClick={() => {
                  if (isMasterAdmin) {
                    setAdminViewMode("full");
                    setAdminTab("analytics");
                  } else {
                    setAdminViewMode("support_only");
                    setAdminTab("support");
                  }
                  setIsAdminOpen(true);
                }}
                className={`cursor-pointer flex items-center justify-center transition-all active:scale-95 rounded-xl ${isMasterAdmin ? "p-2 text-primary hover:bg-gray-100" : "bg-secondary text-white gap-2 px-3 md:px-4 py-2 text-[10px] font-black hover:bg-black"}`}
                title={isMasterAdmin ? t("ড্যাশবোর্ড", "Dashboard") : t("সাপোর্ট", "Support")}
              >
                {isMasterAdmin ? (
                  <LayoutDashboard size={24} className="hover:scale-110 transition-transform" />
                ) : (
                  <Headset size={24} className="hover:scale-110 transition-transform" />
                )}
              </button>
            )}
            <button
              onClick={handleCheckNotifications}
              className="cursor-pointer p-1.5 hover:bg-gray-100 rounded-full transition-colors relative"
              title={t("নোটিফিকেশন", "Notifications")}
            >
              <Bell size={22} className={unseenNotifCount > 0 ? "text-primary fill-primary/10 animate-pulse" : "text-secondary"} />
              {unseenNotifCount > 0 && (
                <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 bg-primary rounded-full border-2 border-white animate-bounce" />
              )}
            </button>
            <button
              onClick={openCartCheckout}
              className="cursor-pointer p-1.5 hover:bg-gray-100 rounded-full transition-colors relative"
            >
              <ShoppingCart size={22} />
              {cartCount > 0 && (
                <span className="absolute top-0 right-0 bg-primary text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center border-2 border-white">
                  {cartCount}
                </span>
              )}
            </button>
            <div className="flex items-center gap-1">
              {!authReady ? (
                <div className="p-1.5 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                </div>
              ) : (
                <>
                  {!user ? (
                    <button
                      className="cursor-pointer p-1.5 hover:bg-gray-100 rounded-full transition-colors group relative"
                      onClick={() => {
                        setIsAuthModalOpen(true);
                        setAuthModalType("login");
                      }}
                      disabled={isLoggingIn}
                      title={t("লগইন", "Login")}
                    >
                      <User
                        size={22}
                        className={
                          isLoggingIn ? "text-gray-300" : "text-gray-600"
                        }
                      />
                      {!isLoggingIn && (
                        <span className="absolute -top-1 -right-1 w-3 h-3 bg-primary border-2 border-white rounded-full flex items-center justify-center">
                          <Plus size={8} className="text-white" />
                        </span>
                      )}
                    </button>
                  ) : (
                    <button
                      className="cursor-pointer p-1.5 hover:bg-gray-100 rounded-full transition-colors relative group border border-transparent hover:border-primary/20"
                      disabled={isLoggingIn}
                      onClick={() => setIsProfileOpen(true)}
                    >
                      {isLoggingIn ? (
                        <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                      ) : (
                        <>
                          <div className="w-6 h-6 rounded-full overflow-hidden flex items-center justify-center bg-primary/5">
                            {(userProfile?.photoURL || user?.photoURL) ? (
                              <img src={userProfile?.photoURL || user?.photoURL || ""} alt="User" loading="lazy" referrerPolicy="no-referrer" className="w-full h-full object-cover transition-transform group-hover:scale-110" />
                            ) : (
                              <User
                                 size={22}
                                 className="text-primary"
                              />
                            )}
                          </div>
                          <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 border-2 border-white rounded-full shadow-sm"></span>
                        </>
                      )}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
        {/* Mobile Search Bar - opens from the search icon in the category bar (stays open while there is a query) */}
        <div className={`px-4 pb-2.5 md:hidden ${isMobileSearchOpen || searchInput ? "" : "hidden"}`}>
          <div className="relative flex items-center w-full">
            <div className="relative flex items-center w-full bg-white border border-gray-200 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/10 rounded-full shadow-2xs transition-all overflow-hidden">
              <div className="pl-3.5 pr-2 text-gray-400 flex items-center pointer-events-none">
                <Search size={18} />
              </div>
              <input
                id="mobile-search-input"
                name="mobile_product_search_query"
                type="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={t("আপনার কাঙ্ক্ষিত পণ্য খুঁজুন...", "Search desired products...")}
                className="w-full bg-transparent py-2.5 pr-20 outline-none text-sm font-medium text-secondary font-sans placeholder:text-gray-400"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <div className="absolute right-2 top-0 bottom-0 flex items-center gap-1">
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full transition-colors touch-manipulation"
                    title="Clear search"
                  >
                    <X size={16} />
                  </button>
                )}
                {siteConfig?.isAiEnabled && adminKeys?.geminiApiKey && (
                  <button
                    type="button"
                    onClick={() => triggerImageSearch()}
                    className="p-1.5 text-gray-400 hover:text-primary transition-colors touch-manipulation"
                    title="Search with Image (AI)"
                  >
                    <Camera size={18} />
                  </button>
                )}
              </div>
            </div>

            {/* Mobile Search Preview Dropdown */}
            {liveSearchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-[100] max-h-[320px] overflow-y-auto no-scrollbar">
                <div className="p-3 bg-gray-50/80 border-b border-gray-100 flex justify-between items-center sticky top-0 bg-white/95 backdrop-blur-sm z-10">
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Search Results ({liveSearchResults.length})</span>
                  <button onMouseDown={() => setSearchInput("")} className="text-[10px] font-black text-primary hover:underline touch-manipulation">Clear</button>
                </div>
                <div className="divide-y divide-gray-50">
                  {liveSearchResults.map((prod) => (
                    <div
                      key={prod.id}
                      onMouseDown={() => {
                        setSelectedProduct(prod);
                        setIsProductDetailsOpen(true);
                        setSearchInput("");
                      }}
                      className="p-3 hover:bg-gray-50 transition-all cursor-pointer flex items-center gap-3 active:bg-gray-100 touch-manipulation"
                    >
                      <img src={prod.image || "/logo.png"} alt={prod.name} className="w-11 h-11 object-cover rounded-lg border border-gray-100 shrink-0 bg-gray-50" />
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-bold text-secondary truncate">{prod.name}</h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs font-extrabold text-primary">৳{getProductPrice(prod, 1)}</span>
                          {prod.oldPrice && (
                            <span className="text-[10px] text-gray-400 line-through">৳{prod.oldPrice}</span>
                          )}
                          {prod.stock <= 0 ? (
                            <span className="text-[8px] bg-red-100 text-red-600 font-bold px-1.5 py-0.2 rounded">Out of Stock</span>
                          ) : prod.isComingSoon ? (
                            <span className="text-[8px] bg-amber-100 text-amber-600 font-bold px-1.5 py-0.2 rounded">Pre-Order</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </header>
      {/* 2. Category bar.
          Home page: Home + every category (▾ opens a small popup with its subcategories).
          Inside a category: ONLY  Home / Category ▾ / Subcategory  - the name is shown once, here.
          Other categories come back when Home is tapped. */}
      {!activeCampaign && !campaignParam && (() => {
        const inCategory = selectedCategory !== "all";
        const goHome = () => {
          setSelectedCategory("all");
          setSelectedSubcategory("all");
          setSearchInput("");
          setSearchQuery("");
          setCurrentPage(1);
          setIsProductDetailsOpen(false);
          setSelectedProduct(null);
          setActiveCategoryNavDropdown(null);
          window.history.pushState({}, "", "/");
        };
        const goTo = (catName: string, sub: string = "all") => {
          const path = sub === "all" ? getCategoryPath(catName) : getCategoryPath(catName, sub);
          setSelectedCategory(catName);
          setSelectedSubcategory(sub);
          setSearchInput("");
          setSearchQuery("");
          setCurrentPage(1);
          setIsProductDetailsOpen(false);
          setSelectedProduct(null);
          setActiveCategoryNavDropdown(null);
          window.history.pushState({ category: catName, subcategory: sub }, "", path);
          window.scrollTo({ top: 0, behavior: "smooth" });
        };
        const openPopupFor = (catName: string, el: HTMLElement) => {
          if (activeCategoryNavDropdown === catName) {
            setActiveCategoryNavDropdown(null);
            return;
          }
          const navEl = el.closest("nav");
          const navRect = navEl?.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          const popupWidth = 224;
          const maxLeft = (navRect?.width || window.innerWidth) - popupWidth - 8;
          setCategoryPopupLeft(Math.max(8, Math.min(r.left - (navRect?.left || 0), maxLeft)));
          setActiveCategoryNavDropdown(catName);
        };
        const popupCat = categories.find((c: any) => c.name === activeCategoryNavDropdown);
        const popupSubs: string[] = popupCat?.subcategories || [];
        const activeCatObj = categories.find((c: any) => c.name === selectedCategory);
        const activeSubs: string[] = activeCatObj?.subcategories || [];
        const cell = "shrink-0 px-3.5 md:px-6 py-2 text-xs md:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer";

        return (
          <nav className="bg-white border-b border-line relative z-30 m-0">
            <div className="container mx-auto px-0 md:px-4 flex">
              <div
                className={`flex flex-1 min-w-0 divide-x divide-gray-200/80 border-x border-gray-200/80 w-full ${
                  inCategory ? "" : "overflow-x-auto no-scrollbar scroll-smooth"
                }`}
              >
                <button
                  type="button"
                  onClick={goHome}
                  className={`${cell} ${inCategory ? "" : "md:flex-1"} ${
                    selectedCategory === "all" ? "bg-primary/5 text-primary" : "text-gray-700 hover:bg-gray-50 hover:text-primary"
                  }`}
                  aria-label={t("হোম", "Home")}
                >
                  <Home size={18} className="shrink-0" />
                </button>

                {inCategory ? (
                  <>
                    {/* Current category - tap to switch subcategory */}
                    <button
                      type="button"
                      onClick={(e) => (activeSubs.length > 0 ? openPopupFor(selectedCategory, e.currentTarget) : goTo(selectedCategory))}
                      className={`${cell} ${
                        selectedSubcategory === "all" ? "text-primary" : "text-secondary hover:text-primary"
                      }`}
                      aria-expanded={activeCategoryNavDropdown === selectedCategory}
                    >
                      {tc(selectedCategory)}
                      {activeSubs.length > 0 && (
                        <ChevronDown
                          size={14}
                          className={`transition-transform duration-200 ${activeCategoryNavDropdown === selectedCategory ? "rotate-180" : ""}`}
                        />
                      )}
                    </button>
                    {selectedSubcategory && selectedSubcategory !== "all" && (
                      <span className="min-w-0 flex items-center px-3.5 md:px-6 py-2 text-xs md:text-sm font-extrabold text-primary">
                        <span className="truncate">{selectedSubcategory}</span>
                      </span>
                    )}
                    <span className="flex-1" aria-hidden="true" />
                  </>
                ) : (
                  categories.map((cat: any) => {
                    const subcats: string[] = cat.subcategories || [];
                    const isOpen = activeCategoryNavDropdown === cat.name;
                    return (
                      <div key={cat.id} className="shrink-0 md:flex-1 flex items-stretch">
                        <a
                          href={getCategoryPath(cat.name)}
                          onClick={(e) => {
                            e.preventDefault();
                            goTo(cat.name);
                          }}
                          className={`${cell} flex-1 ${subcats.length > 0 ? "pr-1.5 md:pr-2" : ""} text-gray-700 hover:bg-gray-50 hover:text-primary`}
                        >
                          {tc(cat.name)}
                        </a>
                        {subcats.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => openPopupFor(cat.name, e.currentTarget.parentElement as HTMLElement)}
                            className={`pl-0.5 pr-2.5 md:pr-3 cursor-pointer transition-colors ${isOpen ? "text-primary" : "text-gray-400 hover:text-primary"}`}
                            aria-label={`${cat.name} subcategories`}
                            aria-expanded={isOpen}
                          >
                            <ChevronDown size={14} className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
              {/* Mobile search toggle (desktop keeps its search box in the header) */}
              <button
                type="button"
                onClick={() => setIsMobileSearchOpen((v) => !v)}
                className={`md:hidden shrink-0 w-12 flex items-center justify-center border-l border-gray-200/80 transition-colors cursor-pointer touch-manipulation ${
                  isMobileSearchOpen ? "bg-primary text-white" : "text-secondary hover:text-primary"
                }`}
                aria-label={t("পণ্য খুঁজুন", "Search products")}
                aria-expanded={isMobileSearchOpen}
                title={t("পণ্য খুঁজুন", "Search products")}
              >
                {isMobileSearchOpen ? <X size={18} /> : <Search size={18} />}
              </button>
            </div>

            {/* Subcategory popup (rendered outside the scrolling bar so it is never cut off) */}
            {popupCat && popupSubs.length > 0 && (
              <>
                <div className="fixed inset-0 z-[998]" onClick={() => setActiveCategoryNavDropdown(null)} aria-hidden="true" />
                <div
                  className="absolute top-full mt-1 w-56 z-[999] bg-white rounded-2xl border border-line shadow-[0_16px_40px_-12px_rgba(38,34,90,0.28)] p-1.5"
                  style={{ left: categoryPopupLeft }}
                  role="menu"
                >
                  {["all", ...popupSubs].map((sub) => {
                    const active = selectedCategory === popupCat.name && (selectedSubcategory || "all") === sub;
                    const label = sub === "all" ? `${t("সব", "All")} ${tc(popupCat.name)}` : sub;
                    return (
                      <a
                        key={sub}
                        href={sub === "all" ? getCategoryPath(popupCat.name) : getCategoryPath(popupCat.name, sub)}
                        onClick={(e) => {
                          e.preventDefault();
                          goTo(popupCat.name, sub);
                        }}
                        role="menuitem"
                        className={`flex items-center justify-between text-left text-[13px] font-bold px-3 py-2.5 rounded-xl transition-colors ${
                          active ? "bg-primary/10 text-primary" : "text-secondary hover:bg-gray-50 hover:text-primary"
                        }`}
                      >
                        <span className="truncate">{label}</span>
                        {active && <Check size={14} className="shrink-0" />}
                      </a>
                    );
                  })}
                </div>
              </>
            )}
          </nav>
        );
      })()}
      {/* 3. Hero Banner Slider (Natural Aspect Ratio, No Crop, No Zoom) */}
      {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && !campaignParam && selectedCategory === "all" && !isBannersResolved && heroBanners.length === 0 && (
        <section className="container mx-auto px-0 md:px-4 mt-0">
          <div className="w-full aspect-[16/7] max-h-[420px] rounded-b-2xl md:rounded-b-3xl bg-gray-100 animate-pulse" />
        </section>
      )}
      {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && !campaignParam && selectedCategory === "all" && heroBanners.length > 0 && (
        <section className="container mx-auto px-0 md:px-4 mt-0 relative group">
          {/* Banner sits flush under the category bar: square top corners, rounded bottom corners */}
          <div 
            className="w-full relative overflow-hidden rounded-b-2xl md:rounded-b-3xl md:border md:border-t-0 md:border-line bg-white select-none"
            onMouseEnter={() => setIsBannerHovered(true)}
            onMouseLeave={() => setIsBannerHovered(false)}
          >
            {/* Natural In-Flow Sizer Image: Establishes container height with width: 100% and height: auto */}
            {(() => {
              const activeBanner = heroBanners[currentBanner % heroBanners.length] || heroBanners[0];
              const rawActiveImg = activeBanner?.image || '';
              if (!rawActiveImg) return null;
              const isDefault = rawActiveImg.includes('ishopbd_hero_banner') || rawActiveImg.includes('unsplash');
              const webpActiveImg = (rawActiveImg.endsWith('.png') || rawActiveImg.endsWith('.jpg') || rawActiveImg.endsWith('.jpeg'))
                ? rawActiveImg.replace(/\.(png|jpg|jpeg)($|\?)/, '.webp$2')
                : rawActiveImg;
              return (
                <div className="w-full h-auto pointer-events-none select-none invisible" aria-hidden="true">
                  <picture className="w-full h-auto block">
                    {/* Phone banner (optional): taller image uploaded separately for phones */}
                    {activeBanner?.mobileImage && (
                      <source media="(max-width: 767px)" srcSet={activeBanner.mobileImage} />
                    )}
                    {isDefault && (
                      <source
                        type="image/webp"
                        media="(max-width: 639px)"
                        srcSet="/ishopbd_hero_banner-mobile.webp"
                      />
                    )}
                    <source
                      type="image/webp"
                      srcSet={isDefault ? '/ishopbd_hero_banner.webp' : webpActiveImg}
                    />
                    <img 
                      src={isDefault ? '/ishopbd_hero_banner.webp' : rawActiveImg}
                      className="w-full h-auto block"
                      style={{ width: '100%', height: 'auto', display: 'block' }}
                      loading="eager"
                      fetchPriority="high"
                      decoding="async"
                      width={1200}
                      height={600}
                      alt=""
                    />
                  </picture>
                </div>
              );
            })()}

            <AnimatePresence mode="popLayout" initial={false} custom={bannerDirection}>
              <motion.div
                key={currentBanner}
                custom={bannerDirection}
                variants={{
                  enter: (direction: number) => ({
                    x: direction > 0 ? "100%" : "-100%",
                    opacity: 1,
                  }),
                  center: {
                    x: "0%",
                    opacity: 1,
                    transition: {
                      x: { type: "spring", stiffness: 300, damping: 30 },
                      opacity: { duration: 0.2 },
                    },
                  },
                  exit: (direction: number) => ({
                    x: direction > 0 ? "-100%" : "100%",
                    opacity: 1,
                    transition: {
                      x: { type: "spring", stiffness: 300, damping: 30 },
                      opacity: { duration: 0.2 },
                    },
                  }),
                }}
                initial="enter"
                animate="center"
                exit="exit"
                drag={heroBanners.length > 1 ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                onDragEnd={(_, { offset, velocity }) => {
                  const swipe = Math.abs(offset.x) > 50 || Math.abs(velocity.x) > 500;
                  if (swipe) {
                    if (offset.x > 0) {
                      setBannerDirection(-1);
                      setCurrentBanner((prev) => (prev - 1 + heroBanners.length) % heroBanners.length);
                    } else {
                      setBannerDirection(1);
                      setCurrentBanner((prev) => (prev + 1) % heroBanners.length);
                    }
                  }
                }}
                className={`absolute inset-0 w-full h-full flex items-center justify-center ${heroBanners[currentBanner % heroBanners.length]?.linkedProductId ? "cursor-pointer" : ""}`}
                onClick={() => {
                  const banner = heroBanners[currentBanner % heroBanners.length];
                  if (banner?.linkedProductId) {
                    const product = products.find((p) => p.id === banner.linkedProductId);
                    if (product) openProductDetails(product);
                  }
                }}
              >
                {(() => {
                  const banner = heroBanners[currentBanner % heroBanners.length] || heroBanners[0];
                  const rawBannerImg = banner?.image || '';
                  if (!rawBannerImg) return null;
                  const isDefaultHero = rawBannerImg.includes('ishopbd_hero_banner') || rawBannerImg.includes('unsplash');
                  const webpBannerImg = (rawBannerImg.endsWith('.png') || rawBannerImg.endsWith('.jpg') || rawBannerImg.endsWith('.jpeg'))
                    ? rawBannerImg.replace(/\.(png|jpg|jpeg)($|\?)/, '.webp$2')
                    : rawBannerImg;
                  return (
                    <picture className="w-full h-full block">
                      {banner?.mobileImage && (
                        <source media="(max-width: 767px)" srcSet={banner.mobileImage} />
                      )}
                      {isDefaultHero && (
                        <source
                          type="image/webp"
                          media="(max-width: 639px)"
                          srcSet="/ishopbd_hero_banner-mobile.webp"
                        />
                      )}
                      <source
                        type="image/webp"
                        srcSet={isDefaultHero ? '/ishopbd_hero_banner.webp' : webpBannerImg}
                      />
                      <img 
                        src={isDefaultHero ? '/ishopbd_hero_banner.webp' : rawBannerImg}
                        className="w-full h-full object-contain block"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        loading="eager"
                        fetchPriority="high"
                        decoding="async"
                        width={1200}
                        height={600}
                        alt={`i SHOP BD ব্যানার ${(currentBanner % heroBanners.length) + 1}`}
                        draggable={false}
                      />
                    </picture>
                  );
                })()}

                {/* Banner Text Overlay (only if title or subtitle exists) */}
                {(heroBanners[currentBanner % heroBanners.length]?.title || heroBanners[currentBanner % heroBanners.length]?.subtitle) && (
                  <div className="absolute inset-0 flex items-center px-6 sm:px-10 md:px-16 text-white bg-black/15 pointer-events-none">
                    <div className="max-w-md">
                      {heroBanners[currentBanner % heroBanners.length]?.title && (
                        <h2
                          className={`${heroBanners[currentBanner % heroBanners.length]?.titleSize || 'text-xl sm:text-2xl md:text-4xl'} mb-1 sm:mb-2 tracking-tight text-white drop-shadow-xl ${
                            heroBanners[currentBanner % heroBanners.length]?.titleFont || 'font-ador'
                          } ${
                            heroBanners[currentBanner % heroBanners.length]?.titleWeight === 'black' ? 'font-black' : 'font-bold'
                          }`}
                        >
                          {heroBanners[currentBanner % heroBanners.length]?.title}
                        </h2>
                      )}
                      {heroBanners[currentBanner % heroBanners.length]?.subtitle && (
                        <p
                          className={`${heroBanners[currentBanner % heroBanners.length]?.subtitleSize || 'text-xs sm:text-sm md:text-base'} opacity-90 text-white/90 drop-shadow-lg ${
                            heroBanners[currentBanner % heroBanners.length]?.subtitleFont || 'font-ador'
                          }`}
                        >
                          {heroBanners[currentBanner % heroBanners.length]?.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Navigation Buttons */}
            {heroBanners.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBannerDirection(-1);
                    setCurrentBanner((prev) => (prev - 1 + heroBanners.length) % heroBanners.length);
                  }}
                  className="absolute left-3 md:left-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-11 sm:h-11 bg-black/35 hover:bg-black/60 rounded-full text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 flex items-center justify-center z-10 shadow-lg cursor-pointer active:scale-95"
                  aria-label="Previous banner"
                >
                  <ChevronLeft size={22} className="md:w-6 md:h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setBannerDirection(1);
                    setCurrentBanner((prev) => (prev + 1) % heroBanners.length);
                  }}
                  className="absolute right-3 md:right-5 top-1/2 -translate-y-1/2 w-9 h-9 sm:w-11 sm:h-11 bg-black/35 hover:bg-black/60 rounded-full text-white backdrop-blur-md transition-all opacity-0 group-hover:opacity-100 flex items-center justify-center z-10 shadow-lg cursor-pointer active:scale-95"
                  aria-label="Next banner"
                >
                  <ChevronRight size={22} className="md:w-6 md:h-6" />
                </button>

                {/* Smooth Indicator Dots */}
                <div className="absolute bottom-3 md:bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1.5 md:gap-2 z-10 bg-black/30 px-3 py-1.5 rounded-full backdrop-blur-md pointer-events-auto">
                  {heroBanners.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBannerDirection(idx > (currentBanner % heroBanners.length) ? 1 : -1);
                        setCurrentBanner(idx);
                      }}
                      className={`transition-all rounded-full cursor-pointer ${
                        idx === (currentBanner % heroBanners.length)
                          ? "w-6 md:w-8 h-2 bg-primary shadow-sm"
                          : "w-2 h-2 bg-white/60 hover:bg-white"
                      }`}
                      aria-label={`Go to slide ${idx + 1}`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}
      <main className={isProductDetailsOpen ? "w-full flex-1 flex flex-col min-h-[800px]" : isCheckoutOpen ? "w-full bg-[#f4f6f8] flex-1 flex flex-col min-h-[800px]" : "container mx-auto px-4 pt-5 pb-8 md:pt-8 flex-1 flex flex-col min-h-[800px]"}>
        <Suspense fallback={<div className="flex-1 flex flex-col items-center justify-center min-h-[400px]"><div className="w-10 h-10 border-4 border-primary/20 border-t-primary rounded-full animate-spin" /></div>}>
          {isCampaignLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center min-h-[400px]">
              <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
              <p className="text-sm font-bold text-gray-500 animate-pulse font-sans">Loading campaign, please wait...</p>
            </div>
          ) : isCheckoutOpen ? (
            <CheckoutModal {...{ ALL_DISTRICTS, availableRewardPoints, calculateTotal, checkoutAddress, checkoutDistrict, checkoutDistrictSearch, checkoutItems, checkoutName, checkoutNote, checkoutPhone, checkoutPhoneFocused, getProductPrice, handleConfirmOrder, isApplyingRewardPoints, isCheckoutDistrictOpen, isOrderProcessing, isOrderSuccess, openProductDetails, paymentMethod, setPaymentMethod, removeItem, savedProfiles, setCheckoutAddress, setCheckoutDistrict, setCheckoutDistrictSearch, setCheckoutName, setCheckoutNote, setCheckoutPhone, setCheckoutPhoneFocused, setIsApplyingRewardPoints, setIsCheckoutDistrictOpen, setIsCheckoutOpen, t, toBengaliNumber, updateQuantity, isCheckoutOpen, checkoutFirstName, setCheckoutFirstName, checkoutLastName, setCheckoutLastName, checkoutThana, setCheckoutThana, checkoutEmail, setCheckoutEmail, districtThanaMap, couponCode, setCouponCode, couponError, handleApplyCoupon, appliedCoupon, setAppliedCoupon, deliveryArea, setDeliveryArea, siteConfig }} getDeliveryCharge={(items: any[], area: any, legacy: any) => couponDeliveryCharge(getDeliveryCharge(items, area, legacy), currentCoupon(couponPool, appliedProductCoupon), items)} productCoupon={currentCoupon(couponPool, appliedProductCoupon)} productCouponCut={couponDiscount(checkoutItems, currentCoupon(couponPool, appliedProductCoupon), (it: any) => getProductPrice(it.product, it.quantity))} productCouponApplies={couponApplies(checkoutItems, currentCoupon(couponPool, appliedProductCoupon))} onRemoveProductCoupon={() => setAppliedProductCoupon(null)} onAddPartner={(p: any, c?: string, sz?: string) => addToCheckout(p, c, sz, 1)} />
          ) : isProductDetailsOpen && selectedProduct ? (
            <ProductDetails {...{ products, selectedProduct, setIsProductDetailsOpen, handleLikeProduct, likedProducts, ZoomableImage, modalDisplayImage, setModalDisplayImage, setUserInteractedWithGallery, getProductPrice, tempSelectedQty, colorValError, setTempSelectedColor, setColorValError, tempSelectedColor, sizeValError, setTempSelectedSize, setSizeValError, tempSelectedSize, setTempSelectedQty, Minus, handleInlineOrderSubmit, inlineOrderPhone, setInlineOrderPhone, setInlinePhoneFocused, inlinePhoneFocused, savedProfiles, selectSavedProfile, inlineOrderName, setInlineOrderName, isInlineDistrictOpen, inlineDistrictSearch, inlineOrderDistrict, setInlineDistrictSearch, setIsInlineDistrictOpen, InlineDistrictModal, isInlineThanaOpen, inlineThanaSearch, inlineOrderThana, setInlineThanaSearch, setIsInlineThanaOpen, districtThanaMap, setInlineOrderThana, inlineOrderAddress, setInlineOrderAddress, inlineOrderNote, setInlineOrderNote, availableRewardPoints, isApplyingRewardPoints, setIsApplyingRewardPoints, inlineOrderSuccess, validateSelections, addToCartInternal, siteConfig, isInlineOrderProcessing, getDeliveryCharge, inlineOrderArea, setWholesaleSizeQty, sumValues, wholesaleSizeQty, isInlineDistrictOpenWholesale, inlineDistrictSearchWholesale, ALL_DISTRICTS, setInlineOrderDistrict, setInlineOrderArea, isInlineThanaOpenWholesale, inlineThanaSearchWholesale, cleanLatex, activeReviews, isReviewsLoading, setReviewForm, reviewForm, user, handleReviewImageUpload, submitReview, isSubmittingReview, relatedProducts, t, ProductCard, openProductDetails, handleBuyNow, isProductDetailsOpen, onSupportClick: () => setIsChatOpen(true), inlineCoupon: { coupons: couponPool, applied: appliedProductCoupon, code: couponCode, setCode: setCouponCode, error: couponError, apply: (items: any[]) => handleApplyCoupon(items), remove: () => setAppliedProductCoupon(null) }, inlinePartner: { lines: inlinePartnerLines, add: (pp: any, c?: string, sz?: string) => setInlinePartnerLines((prev) => prev.some((l: any) => l.product?.id === pp.id) ? prev : [...prev, { product: pp, quantity: 1, color: c, size: sz }]), remove: (id: string) => setInlinePartnerLines((prev) => prev.filter((l: any) => l.product?.id !== id)) } }} />
          ) : (
            <>
              <h1 className="sr-only">
                {selectedCategory && selectedCategory.toLowerCase() !== "all"
                  ? `${selectedSubcategory && selectedSubcategory.toLowerCase() !== "all" ? `${selectedSubcategory} – ` : ""}${selectedCategory} Price in Bangladesh`
                  : "iShopBD (আই শপ বিডি) – Online Shopping in Bangladesh"}
              </h1>
              <ShopList {...{ brands, categories, activeCampaign, cleanLatex, setActiveCampaign, Home, selectedCategory, searchQuery, isTrendingFilterActive, newArrivals, t, ProductCard, openProductDetails, handleBuyNow, handleLikeProduct, likedProducts, featuredProducts, featuredScrollRef, handleFeaturedScroll, featuredScrollPercent, setFeaturedScrollPercent, handleFeaturedSliderChange, isProductDetailsOpen, flashSaleProducts, selectedBrand, minPrice, maxPrice, setIsTrendingFilterActive, setSelectedCategory, setSearchInput, setSelectedBrand, setMinPrice, setMaxPrice, setIsFilterMenuOpen, isFilterMenuOpen, sortBy, setSortBy, FilterMenuModal, isLoading, productsPerPage, ProductSkeleton, filteredProducts, PackageOpen, currentPage, setCurrentPage, selectedSubcategory, setSelectedSubcategory, setIsMobileCategoryDrawerOpen }} />
            </>
          )}
        </Suspense>
      </main>
        {/* Secondary Banner Slider - Added here before trending */}
        {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && secondaryBanners.length > 0 && (
          <section className="mb-12 container mx-auto px-4">
             <div className="relative overflow-hidden group rounded-xl">
                <AnimatePresence mode="wait">
                   <motion.div
                      key={Math.floor(Date.now() / 5000) % secondaryBanners.length}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 1 }}
                      className="relative w-full cursor-pointer"
                      onClick={() => {
                         const currentIdx = Math.floor(Date.now() / 5000) % secondaryBanners.length;
                         const banner = secondaryBanners[currentIdx];
                         if (banner?.linkedProductId) {
                            const prod = products.find(p => p.id === banner.linkedProductId);
                            if (prod) openProductDetails(prod);
                         }
                      }}
                   >
                      <img loading="lazy" 
                         src={secondaryBanners[Math.floor(Date.now() / 5000) % secondaryBanners.length]?.image} 
                         className="w-full h-auto block"
                         alt="Secondary Banner"
                      />
                      {/* Lighting Shimmer Effect */}
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/40 to-transparent -translate-x-full animate-[shimmer_2s_infinite] pointer-events-none"></div>
                   </motion.div>
                      </AnimatePresence>
    </div>
          </section>
        )}
        {/* Category Sections (Replaces Trending Selection) */}
        {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && categories.map((cat) => {
          const catProducts = productsByCategory[cat.name] || [];
          if (catProducts.length === 0) return null;
          
          return (
            <section key={cat.id} className="mb-8 container mx-auto px-4">
              <div className="flex items-end justify-between gap-3 mb-3 md:mb-4">
                <h3 className="text-lg md:text-2xl font-extrabold text-secondary">
                  {tc(cat.name)}
                </h3>
                <button
                  onClick={() => {
                    setSelectedCategory(cat.name);
                    setTimeout(() => {
                      document.getElementById("product-display-section")?.scrollIntoView({ behavior: "smooth" });
                    }, 100);
                  }}
                  className="text-xs md:text-sm font-bold text-primary hover:text-primary/80 flex items-center gap-1 group"
                >
                  <span>{t("সব দেখুন", "View All")}</span>
                  <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>

              {/* Multi-layer Product Grid (2-3 rows / layers on mobile & desktop) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 md:gap-4">
                {catProducts.slice(0, 10).map((product) => (
                  <div key={product.id} className="w-full">
                    <ProductCard 
                      product={product}
                      openProductDetails={openProductDetails}
                      t={t}
                      handleBuyNow={handleBuyNow}
                      handleLikeProduct={handleLikeProduct}
                      isLiked={likedProducts.includes(product.id)}
                    />
                  </div>
                ))}
              </div>

              {/* View More Pill Button if category has more than 10 products */}
              {catProducts.length > 10 && (
                <div className="flex justify-center mt-6">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.name);
                      setTimeout(() => {
                        document.getElementById("product-display-section")?.scrollIntoView({ behavior: "smooth" });
                      }, 100);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-white hover:bg-primary text-secondary hover:text-white border border-gray-200 hover:border-primary font-bold text-xs shadow-xs transition-all duration-200 group active:scale-95 cursor-pointer"
                  >
                    <span>{t(`${tc(cat.name)}-এর সব পণ্য দেখুন (${catProducts.length}টি)`, `View All ${catProducts.length} Products in ${tc(cat.name)}`)}</span>
                    <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                  </button>
                </div>
              )}
            </section>
          );
        })}
        {/* Delivery Policy Notice */}
        {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && (
          <div className="mb-4 container mx-auto px-4">
            <div className="bg-white rounded-2xl p-4 md:p-5 border border-line border-l-4 border-l-primary">
              <div className="flex items-start gap-3 md:gap-4">
                <div className="bg-primary/10 text-primary p-2.5 rounded-xl flex-shrink-0">
                  <Award size={22} />
                </div>
                <div>
                  <h4 className="text-base md:text-lg font-extrabold text-secondary mb-1">
                    {t("ডেলিভারি ও পেমেন্ট পলিসি", "Important Delivery & Payment Policy")}
                  </h4>
                  <p className="text-sm text-muted leading-relaxed">
                    {t("আমাদের প্রতিটি ডেলিভারি খুব যত্ন সহকারে করা হয়। তবে নিরাপত্তার কারণে,", "Every delivery of ours is done with extreme care. However, for security purposes,")}
                    {" "}<span className="font-bold text-secondary">
                      {t("দয়া করে ডেলিভারি ম্যানের সামনে পণ্য আনবক্স করে চেক করে নিন।", "please unbox and check the product in front of the delivery man.")}
                    </span>
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
        {/* Trust Badge / Feature Bar */}
        {!isProductDetailsOpen && !isCheckoutOpen && !activeCampaign && (
          <div className="mb-10 container mx-auto px-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 md:gap-4">
              {/* Delivery Charge */}
              <button
                onClick={() => setIsDeliveryInfoOpen(true)}
                className="flex items-center gap-3 bg-white border border-line rounded-2xl px-3 py-3 md:px-4 md:py-4 hover:border-secondary/30 transition-colors group text-left"
              >
                <div className="text-secondary bg-cream w-10 h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Truck size={20} />
                </div>
                <div>
                  <p className="text-[13px] md:text-sm font-extrabold text-secondary leading-tight group-hover:text-primary transition-colors">
                    Delivery Charge
                  </p>
                  <p className="text-[11px] font-medium text-muted leading-snug mt-0.5">
                    Inside Dhaka ৳70 | Outside ৳130
                  </p>
                </div>
              </button>
              {/* 100% Authentic */}
              <div className="flex items-center gap-3 bg-white border border-line rounded-2xl px-3 py-3 md:px-4 md:py-4">
                <div className="text-secondary bg-cream w-10 h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Award size={20} />
                </div>
                <div>
                  <p className="text-[13px] md:text-sm font-extrabold text-secondary leading-tight">
                    100% Authentic
                  </p>
                  <p className="text-[11px] font-medium text-muted leading-snug mt-0.5">
                    Guaranteed Quality
                  </p>
                </div>
              </div>
              {/* Secure Payment */}
              <div className="flex items-center gap-3 bg-white border border-line rounded-2xl px-3 py-3 md:px-4 md:py-4">
                <div className="text-secondary bg-cream w-10 h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center flex-shrink-0">
                  <CreditCard size={20} />
                </div>
                <div>
                  <p className="text-[13px] md:text-sm font-extrabold text-secondary leading-tight">
                    Secure Payment
                  </p>
                  <p className="text-[11px] font-medium text-muted leading-snug mt-0.5">
                    Bkash / Nagad / Card / Cash
                  </p>
                </div>
              </div>
              {/* 24/7 Support */}
              <div className="flex items-center gap-3 bg-white border border-line rounded-2xl px-3 py-3 md:px-4 md:py-4">
                <div className="text-secondary bg-cream w-10 h-10 md:w-11 md:h-11 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Headset size={20} />
                </div>
                <div>
                  <p className="text-[13px] md:text-sm font-extrabold text-secondary leading-tight">
                    Customer Support
                  </p>
                  <p className="text-[11px] font-medium text-muted leading-snug mt-0.5">
                    Dedicated Helpline Service
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      <AnimatePresence>
        {isMultiOrderSelectionOpen && <MultiOrderSelectionModal {...{ isMultiOrderSelectionOpen, setIsMultiOrderSelectionOpen, products, activeCampaign, cartItems, openProductDetails, setCartItems, addToCartInternal, setIsCheckoutOpen, cartCount, getProductPrice, proceedToCheckoutFromMulti, t }} />}
      </AnimatePresence>
      <AnimatePresence>
        {selectedOrderForRefund && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setSelectedOrderForRefund(null)}
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-6 flex flex-col gap-6"
            >
              <div className="flex items-center justify-between border-b pb-4">
                <h3 className="text-xl font-black text-secondary flex items-center gap-2">
                  <RefreshCcw className="text-primary" size={24} /> রিফান্ড রিকোয়েস্ট
                </h3>
                <button
                  onClick={() => setSelectedOrderForRefund(null)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X size={20} className="text-gray-400" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                   <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">অর্ডার ID</p>
                   <p className="text-sm font-bold text-secondary">#{String(selectedOrderForRefund.displayId || selectedOrderForRefund.id).slice(-6).toUpperCase()}</p>
                </div>
                <div>
                   <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">রিফান্ড এমাউন্ট</p>
                   <p className="text-lg font-black text-primary">৳{selectedOrderForRefund.total}</p>
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2">রিফান্ড চাওয়ার কারণ</label>
                  <textarea
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                          placeholder="পণ্যটি কেন ফেরত দিতে চান বিস্তারিত লিখুন..."
                    rows={4}
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3 text-sm font-bold focus:border-primary focus:outline-none transition-colors resize-none"
                  />
                </div>
              </div>
              <button
                onClick={handleRequestRefund}
                disabled={isSubmittingRefund || !refundReason.trim()}
                className="w-full bg-primary text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-primary/20 hover:scale-[1.02] transition-all active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isSubmittingRefund ? "পাঠানো হচ্ছে..." : "সাবমিট করুন"} <ChevronRight size={18} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isCourierModalOpen && courierSelection.order && (
          <div className="fixed inset-0 z-[600] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
              onClick={() => setIsCourierModalOpen(false)}
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-3xl shadow-2xl p-6 flex flex-col gap-6"
            >
              <div className="flex items-center justify-between border-b pb-4">
                <h3 className="text-xl font-black text-secondary flex items-center gap-2">
                  <Truck className="text-primary" size={24} /> কুরিয়ারে পাঠান
                </h3>
                <button
                  onClick={() => setIsCourierModalOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X size={20} className="text-gray-400" />
                </button>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2">কুরিয়ার সার্ভিস</label>
                  <div className="grid grid-cols-3 gap-2">
                    {["Steadfast", "Pathao", "RedX"].map((service) => (
                      <button
                        key={service}
                        onClick={() => setCourierSelection({...courierSelection, service})}
                        className={`py-3 rounded-xl text-xs font-bold border-2 transition-all ${
                          courierSelection.service === service 
                            ? "border-primary bg-primary/5 text-primary" 
                            : "border-gray-100 text-gray-500 hover:border-gray-200"
                        }`}
                      >
                        {service}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2">ট্র্যাকিং আইডি (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    value={courierSelection.trackingId}
                    onChange={(e) => setCourierSelection({...courierSelection, trackingId: e.target.value})}
                    placeholder="উদা: SF12345678"
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3 text-sm font-bold focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2">ক্যাশ কালেকশন পরিমাণ</label>
                  <input
                    type="number"
                    value={courierSelection.codAmount === undefined ? (courierSelection.order?.codAmount !== undefined ? courierSelection.order.codAmount : (courierSelection.order?.total || 0)) : courierSelection.codAmount}
                    onChange={(e) => setCourierSelection({...courierSelection, codAmount: e.target.value === "" ? 0 : Number(e.target.value)})}
                    placeholder="উদা: 500"
                    className="w-full bg-gray-50 border-2 border-gray-100 rounded-xl px-4 py-3 text-sm font-bold focus:border-primary focus:outline-none transition-colors"
                  />
                </div>
                <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-blue-500 text-white rounded-lg">
                      <Copy size={16} />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-blue-900 uppercase tracking-widest mb-1">অটো-কপি ফিচাট</p>
                      <p className="text-[10px] text-blue-700 font-bold leading-relaxed">কনফার্ম করলে কাস্টমারের সকল তথ্য (নাম, ফোন, ঠিকানা) অটোমেটিক কপি হয়ে যাবে কুরিয়ার প্যানেলে পেস্ট করার জন্য।</p>
                    </div>
                  </div>
                </div>
              </div>
              <button
                onClick={handleConfirmCourier}
                className="w-full bg-primary text-white py-4 rounded-2xl font-black text-sm shadow-xl shadow-primary/20 hover:scale-[1.02] transition-all active:scale-95 flex items-center justify-center gap-2"
              >
                শিপিং কনফার্ম করুন <ChevronRight size={18} />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isAdminOpen && <AdminPanel {...{ isAdminOpen, activeBanners, activeProductDropdown, addVariant, adminChatEndRef, adminEndDate, adminKeys, adminList, adminOrderAreaFilter, adminOrdersLimit, adminReplyingTo, adminReviews, adminStartDate, adminTab, adminViewMode, allOrderPhones, blacklist, bulkNotifForm, bulkSmsMessage, bulkSmsPage, bulkSmsProgress, bulkSmsResult, bulkSmsSearch, bulkSmsSelectedPhones, campaigns, categories, checkCourierReport, copyCategoryLink, copyLandingPageLink, courierReports, deleteCampaign, deleteCategory, deleteOrder, deleteProduct, deletingCatId, editingAdmin, editingBanner, editingCampaign, editingCategory, editingProduct, expenses, exportDropdownRef, exportOrdersToCSV, fetchAdminReviews, filteredOrders, formatOrderGroupDate, getCustomerStats, getProductPrice, getOrderLocalDateString, handleAddAdmin, handleCompleteIncompleteOrder, handleAdminChatImageUpload, handleAdminImageUpload, handleAdminMultiImageUpload, handleAdminReply, handleAdminVoiceToggle, handleApproveRefund, handleApproveReview, handleDeleteAdmin, handleDeleteBanner, handleDeleteReviewAdmin, handleDuplicateProduct, handleEditUserBalance, handleBulkPrintStickers, handlePrintInvoice, handleQuickEditOrderItems, handleRejectReview, handleSaveBanner, handleSaveQuickEdit, handleSaveSiteConfig, handleSelectAll, handleSelectOrder, handleSendBulkNotification, handleSendBulkSms, handleSendDirectNotification, handleSendIndividualSms, handleSetPrimaryImage, handleToggleReaction, handleUpdateAdmin, handleUpdateOrderStatus, handleUpdatePaymentMethod, handleVariantImageUpload, incompleteOrders, individualSmsMessage, individualSmsOrder, isAdminRecording, isAdminReviewsLoading, isExportDropdownOpen, isMasterAdmin, isSendingBulkNotif, isSendingBulkSms, isSendingIndividualSms, isSyncingCourier, isUsersLoading, limit, loadingCourierReports, newAdminEmail, newAdminPassword, newAdminPhone, newAdminRole, newBanner, notifications, openLandingEditor, orderHistory, orderSearchQuery, productDropdownRef, productFormErrors, products, query, quickEditData, quickEditOrderId, refundRequests, removeImage, removeVariant, replyMessage, reportTimeframe, saveCampaign, saveCategory, saveProduct, selectChat, selectedChat, selectedOrderIds, selectedOrderStatusFilter, sendToCourier, setActiveProductDropdown, setAdminEndDate, setAdminKeys, setAdminOrderAreaFilter, setAdminOrdersLimit, setAdminReplyingTo, setAdminStartDate, setAdminTab, setBulkNotifForm, setBulkSmsMessage, setBulkSmsPage, setBulkSmsSearch, setBulkSmsSelectedPhones, setCompletedOrderReceipt, setCourierModalPhone, setEditingAdmin, setEditingBanner, setEditingCampaign, setEditingCategory, setEditingProduct, setIndividualSmsMessage, setIndividualSmsOrder, setIsAdminOpen, setIsCourierHistoryModalOpen, setIsExportDropdownOpen, setIsQuotaExceeded, setIsUsersLoading, setNewAdminEmail, setNewAdminPassword, setNewAdminPhone, setNewAdminRole, setNewBanner, setNotifications, setOrderSearchQuery, setProductFormErrors, setQuickEditData, setQuickEditOrderId, setReplyMessage, setReportTimeframe, setSelectedChat, setSelectedOrderForDetails, setSelectedOrderStatusFilter, setShowOnlyPreOrders, setSiteConfig, setUserList, setUserListSearch, showOnlyPreOrders, siteConfig, supportChats, syncAllCourierStatuses, syncSingleCourierStatus, syncingOrderId, toggleBlacklist, togglePublishStatus, userList, userListSearch, isSavingProduct, deletedOrders, restoreOrder, permanentDeleteOrder }} />}
      </AnimatePresence>
      <AnimatePresence>
        {selectedOrderForDetails && (
          <OrderDetailsModal
            selectedOrderForDetails={selectedOrderForDetails}
            setSelectedOrderForDetails={setSelectedOrderForDetails}
            isAdminVerified={isAdminVerified}
            isEditingOrder={isEditingOrder}
            setIsEditingOrder={setIsEditingOrder}
            editingOrderData={editingOrderData}
            setEditingOrderData={setEditingOrderData}
            handleUpdateOrderDetails={handleUpdateOrderDetails}
            orderHistory={orderHistory}
            setOrderHistory={setOrderHistory}
            handleUpdatePaymentMethod={handleUpdatePaymentMethod}
            sendToCourier={sendToCourier}
            handleUpdateOrderStatus={handleUpdateOrderStatus}
            getProductPrice={getProductPrice}
            syncSingleCourierStatus={syncSingleCourierStatus}
            syncingOrderId={syncingOrderId}
            courierReports={courierReports}
            loadingCourierReports={loadingCourierReports}
            checkCourierReport={checkCourierReport}
            products={products}
            coupons={adminCoupons}
          />
        )}
      </AnimatePresence>
      {/* Courier History Modal */}
      <AnimatePresence>
        {isCourierHistoryModalOpen && <CourierHistoryModal {...{ isCourierHistoryModalOpen, setIsCourierHistoryModalOpen, courierModalPhone, setCourierModalPhone, checkCourierReport, loadingCourierReports, courierReports, AlertTriangle }} />}
      </AnimatePresence>
      {/* Floating Admin/Support Button */}
      <div className="fixed right-4 md:right-6 bottom-[calc(84px+env(safe-area-inset-bottom,0px))] md:bottom-6 z-[100] flex flex-col items-end gap-3">
        {isAdmin && (
          <>
            {/* Support & Orders / Messenger Button */}
            <button
              onClick={() => {
                setAdminViewMode(isMasterAdmin ? "full" : "support_only");
                setAdminTab(isMasterAdmin ? "analytics" : "orders");
                setIsAdminOpen(true);
              }}
              className="w-12 h-12 md:w-14 md:h-14 bg-secondary hover:bg-navy text-white rounded-full shadow-lg hover:scale-105 active:scale-95 transition-all flex items-center justify-center relative group border-2 border-white/20 cursor-pointer"
              title="Support & Orders"
            >
              <Headset size={24} strokeWidth={2.5} />
              {(supportChats.filter(c => c.unreadByAdmin).length > 0 || orderHistory.filter(o => o.status === "pending").length > 0) && (
                <span className="absolute top-0 right-0 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white animate-bounce">
                  {(supportChats.filter(c => c.unreadByAdmin).length + orderHistory.filter(o => o.status === "pending").length)}
                </span>
              )}
              <span className="absolute right-full mr-3 bg-navy text-white px-2.5 py-1 rounded-lg text-xs font-bold shadow-md opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                সাপোর্ট ও মেসেঞ্জার
              </span>
            </button>
          </>
        )}
      </div>
      {/* Toast Notification */}
      <AnimatePresence>
        {showToast && (
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 50, opacity: 0 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[300] bg-secondary text-white px-6 py-3 rounded-full shadow-2xl flex items-center gap-2"
          >
            <ShoppingCart size={18} className="text-primary" />
            <span className="text-sm font-bold text-white">
                    পণ্যটি কার্টে যোগ করা হয়েছে!
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      {/* 5. Footer */}
      {/* 9. User Profile Modal */}
      <AnimatePresence>
        {isProfileOpen && user && (
          <ProfileModal
            isProfileOpen={isProfileOpen}
            setIsProfileOpen={setIsProfileOpen}
            user={user}
            userProfile={userProfile}
            handleProfileImageUpload={handleProfileImageUpload}
            t={t}
            setIsDepositModalOpen={setIsDepositModalOpen}
            isAdmin={isAdmin}
            setIsAdminOpen={setIsAdminOpen}
            profileTab={profileTab}
            setProfileTab={setProfileTab}
            handleLogout={handleLogout}
            transactions={transactions}
            orderHistory={orderHistory}
            language={language}
            getProductPrice={getProductPrice}
            setSelectedOrderForRefund={setSelectedOrderForRefund}
            setRefundReason={setRefundReason}
            refundRequests={refundRequests}
          />
        )}
      </AnimatePresence>
      {/* 10. Deposit Modal */}
      <AnimatePresence>
        {isDepositModalOpen && <DepositModal {...{ isDepositModalOpen, setIsDepositModalOpen, handleDepositSubmit, setDepositAmount, depositAmount, setDepositMethod, depositMethod, depositTrxId, setDepositTrxId, isPaymentSimulating }} />}
      </AnimatePresence>
      <SiteFooter
        siteConfig={siteConfig}
        setIsAppDownloadModalOpen={setIsAppDownloadModalOpen}
        setActivePolicy={setActivePolicy}
      />
      {/* Customer support button (computer). On phones Support lives in the bottom bar and the product page bar. */}
      {!isAdmin && (
        <button
          onClick={() => setIsChatOpen(true)}
          className="hidden md:flex fixed bottom-6 right-6 w-14 h-14 bg-primary hover:bg-primary-dark text-white rounded-full shadow-lg shadow-primary/25 items-center justify-center transition-colors z-[60]"
          title={t("কাস্টমার সাপোর্ট", "Customer Support")}
          aria-label={t("কাস্টমার সাপোর্ট", "Customer Support")}
        >
          <Headset size={26} />
        </button>
      )}

      {/* Mobile Bottom Sticky Navigation */}
      <MobileBottomNav
        cartCount={cartCount}
        onHomeClick={() => {
          setIsProductDetailsOpen(false);
          setSelectedProduct(null);
          setIsAdminOpen(false);
          setActiveCampaign(null);
          setSelectedCategory("all");
          setSelectedSubcategory("all");
          setSearchInput("");
          setSearchQuery("");
          setIsChatOpen(false);
          setIsProfileOpen(false);
          setIsCheckoutOpen(false);
          setIsNotifOpen(false);
          setCurrentPage(1);
          window.history.pushState({}, "", "/");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onCategoryClick={() => setIsMobileCategoryDrawerOpen(true)}
        onTrackClick={() => setIsTrackingOpen(true)}
        onSupportClick={() => setIsChatOpen(true)}
        onCartClick={() => setIsCartDrawerOpen(true)}
        isProductDetailsOpen={isProductDetailsOpen}
        isCheckoutOpen={isCheckoutOpen}
        t={t}
      />

      {/* Mobile Category Drawer */}
      <AnimatePresence>
        {isMobileCategoryDrawerOpen && (
          <MobileCategoryDrawer
            isOpen={isMobileCategoryDrawerOpen}
            onClose={() => setIsMobileCategoryDrawerOpen(false)}
            categories={categories}
            selectedCategory={selectedCategory}
            selectedSubcategory={selectedSubcategory}
            onSelectCategory={(catName: string, subName?: string) => {
              setSelectedCategory(catName);
              const sub = subName || "all";
              setSelectedSubcategory(sub);
              setCurrentPage(1);
              setIsProductDetailsOpen(false);
              setSelectedProduct(null);
              setIsAdminOpen(false);
              setIsCheckoutOpen(false);
              const targetPath = getCategoryPath(catName, sub);
              window.history.pushState({ category: catName, subcategory: sub }, "", targetPath);
              document.getElementById("product-display-section")?.scrollIntoView({ behavior: "smooth" });
            }}
            t={t}
            tc={tc}
          />
        )}
      </AnimatePresence>
      {/* AI Chat Support Modal */}
      <AnimatePresence>
        {isChatOpen && <ChatModal {...{ setIsChatOpen, chatMessages, user, sessionId, handleToggleReaction, setChatReplyingTo, chatEndRef, chatReplyingTo, handleSendMessage, handleImageUpload, chatMessage, setChatMessage, handleVoiceToggle, isRecording, isChatOpen, chatIdentity, saveChatIdentity }} />}
      </AnimatePresence>
      {/* Custom Auth Modal */}
      <AnimatePresence>
        {isAuthModalOpen && <AuthModal {...{ setIsAuthModalOpen, authModalType, handleCustomAuth, authName, setAuthName, authIdentifier, setAuthIdentifier, authPassword, setAuthPassword, isAuthLoading, handleLogin, Facebook, setAuthModalType, isAuthModalOpen }} />}
      </AnimatePresence>
      {/* Notification Drawer */}
      <AnimatePresence>
        {isNotifOpen && <NotifModal {...{ setIsNotifOpen, notifications, handleClearAllNotifications, handleDismissNotification, Info, products, setSelectedProduct, setIsProductDetailsOpen, toast, isNotifOpen, setIsTrackingOpen, setTrackingInput, handleTrackOrder }} />}
      </AnimatePresence>
      {/* Admin Verification Modal */}
      <AnimatePresence>
        {isAdmin && !isAdminVerified && (
          <AdminPasswordModal
            isAdmin={isAdmin}
            isAdminVerified={isAdminVerified}
            is2FAPending={is2FAPending}
            adminOTPSent={adminOTPSent}
            setAdminOTPSent={setAdminOTPSent}
            isSendingOTP={isSendingOTP}
            handleSendAdminOTP={handleSendAdminOTP}
            adminOTPInput={adminOTPInput}
            setAdminOTPInput={setAdminOTPInput}
            handleVerifyOTP={handleVerifyOTP}
            adminOTPError={adminOTPError}
            showAdminPassword={showAdminPassword}
            setShowAdminPassword={setShowAdminPassword}
            adminPasswordInput={adminPasswordInput}
            setAdminPasswordInput={setAdminPasswordInput}
            handleVerifyAdminPassword={handleVerifyAdminPassword}
            adminPasswordError={adminPasswordError}
          />
        )}
      </AnimatePresence>
      {/* Policy Modal */}
      <AnimatePresence>
        {activePolicy && (
          <PolicyModal
            activePolicy={activePolicy}
            setActivePolicy={setActivePolicy}
            siteConfig={siteConfig}
          />
        )}
      </AnimatePresence>

      {/* App Download Modal */}
      <AnimatePresence>
        {isAppDownloadModalOpen && (
          <AppDownloadModal
            isOpen={isAppDownloadModalOpen}
            onClose={() => setIsAppDownloadModalOpen(false)}
            siteConfig={siteConfig}
            deferredPrompt={deferredPrompt}
            handleInstallPWA={handleInstallPWA}
          />
        )}
      </AnimatePresence>
      {/* Slide-over Cart Drawer */}
      <AnimatePresence>
        {isCartDrawerOpen && (
          <CartDrawerModal
            isCartDrawerOpen={isCartDrawerOpen}
            setIsCartDrawerOpen={setIsCartDrawerOpen}
            cartItems={cartItems}
            cartCount={cartCount}
            updateQuantity={updateQuantity}
            removeItem={removeItem}
            getProductPrice={getProductPrice}
            setCheckoutItems={setCheckoutItems}
            setIsCheckoutOpen={setIsCheckoutOpen}
            detectLocation={detectLocation}
          />
        )}
      </AnimatePresence>
      {/* PWA Install Banner */}
      {showInstallPrompt && (
        <div className="fixed bottom-6 left-6 right-6 md:left-auto md:max-w-sm bg-white/95 backdrop-blur-md rounded-2xl border border-gray-100 shadow-2xl p-5 z-[500] flex flex-col gap-4 animate-in slide-in-from-bottom duration-300">
          <div className="flex gap-3">
            <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center shrink-0">
              <Download className="text-primary" size={24} />
            </div>
            <div>
              <h4 className="text-sm font-black text-secondary">i SHOP BD অ্যাপ ডাউনলোড করুন</h4>
              <p className="text-xs text-gray-500 font-bold mt-1">অফলাইনে শপিং করতে এবং দ্রুত অর্ডারের জন্য হোম স্ক্রিনে যোগ করুন।</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setShowInstallPrompt(false)}
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-secondary text-[11px] font-black py-2.5 rounded-xl transition-all active:scale-95 text-center uppercase tracking-widest"
            >
              পরে করুন
            </button>
            <button
              onClick={handleInstallPWA}
              className="flex-1 bg-primary text-white text-[11px] font-black py-2.5 rounded-xl shadow-md shadow-primary/20 hover:bg-red-700 transition-all active:scale-95 text-center uppercase tracking-widest"
            >
              ইন্সটল করুন
            </button>
          </div>
        </div>
      )}

      {/* Notification Permission Banner */}
      {showPushPrompt && (
        <div className="fixed bottom-6 left-6 right-6 md:left-auto md:max-w-sm bg-white/95 backdrop-blur-md rounded-2xl border border-primary/20 shadow-2xl p-5 z-[500] flex flex-col gap-4 animate-in slide-in-from-bottom duration-300">
          <div className="flex gap-3">
            <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0">
              <Bell className="text-primary animate-bounce" size={24} />
            </div>
            <div>
              <h4 className="text-sm font-black text-secondary">অর্ডার ও অফারের নোটিফিকেশন</h4>
              <p className="text-xs text-gray-500 font-bold mt-1">আপনার অর্ডারের লাইভ আপডেট ও এক্সক্লুসিভ অফার সরাসরি পেতে নোটিফিকেশন চালু করুন।</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => {
                setShowPushPrompt(false);
                sessionStorage.setItem("push_prompt_dismissed", "true");
              }}
              className="flex-1 bg-gray-100 hover:bg-gray-200 text-secondary text-[11px] font-black py-2.5 rounded-xl transition-all active:scale-95 text-center uppercase tracking-widest cursor-pointer"
            >
              পরে করুন
            </button>
            <button
              onClick={handleEnablePushNotifications}
              className="flex-1 bg-primary text-white text-[11px] font-black py-2.5 rounded-xl shadow-md shadow-primary/20 hover:bg-red-700 transition-all active:scale-95 text-center uppercase tracking-widest cursor-pointer flex items-center justify-center gap-1.5"
            >
              <Bell size={14} /> চালু করুন
            </button>
          </div>
        </div>
      )}
      <AnimatePresence>
        {isDeliveryInfoOpen && <DeliveryInfoModal {...{ setIsDeliveryInfoOpen, isDeliveryInfoOpen }} />}
      </AnimatePresence>
            <AnimatePresence>
              {editingUserBalance && (
                <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
                  <div className="bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
              <div className="p-8 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center">
                    <Wallet size={20} />
                  </div>
                  <h4 className="text-xl font-black text-secondary">ব্যালেন্স এডিট</h4>
                </div>
                <button 
                  onClick={() => setEditingUserBalance(null)}
                  className="p-2 hover:bg-gray-100 rounded-xl transition-colors text-gray-400"
                >
                  <X size={20} />
                </button>
              </div>
              
              <div className="p-8 space-y-6">
                <div>
                   <p className="text-sm font-bold text-gray-500 mb-1">ইউজার</p>
                   <p className="font-black text-secondary">{editingUserBalance.displayName || editingUserBalance.email}</p>
                   <p className="text-xs text-gray-400 font-bold">
                     {editingUserBalance.email?.endsWith("@mobile.user") ? editingUserBalance.email.replace("@mobile.user", "") : editingUserBalance.email}
                   </p>
                </div>
                <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10">
                   <p className="text-[10px] font-black text-primary uppercase tracking-widest mb-1">বর্তমান ব্যালেন্স</p>
                   <p className="text-2xl font-black text-secondary">৳{editingUserBalance.balance || 0}</p>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2 ml-1">নতুন ব্যালেন্স লিখুন</label>
                  <input 
                    type="number"
                    value={newBalanceInput}
                    onChange={(e) => setNewBalanceInput(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-100 rounded-2xl py-4 px-6 text-xl font-black text-secondary focus:border-primary outline-none transition-all shadow-inner"
                    placeholder="0.00"
                    autoFocus
                  />
                </div>
              </div>
              <div className="p-6 bg-gray-50 border-t border-gray-100 flex gap-4">
                <button 
                  onClick={() => setEditingUserBalance(null)}
                  className="flex-1 py-4 rounded-2xl bg-white border border-gray-200 text-gray-600 font-black text-sm hover:bg-gray-100 transition-all active:scale-95"
                >
                  বাতিল
                </button>
                <button 
                  onClick={confirmBalanceUpdate}
                  disabled={isSyncingData}
                  className="flex-1 py-4 rounded-2xl bg-primary text-white font-black text-sm shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {isSyncingData ? (
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    "আপডেট করুন"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
      {/* Order Receipt Modal */}
      <AnimatePresence>
        {completedOrderReceipt && (
          <ReceiptModal
            completedOrderReceipt={completedOrderReceipt}
            setCompletedOrderReceipt={setCompletedOrderReceipt}
            receiptRef={receiptRef}
            handleDownloadReceipt={handleDownloadReceipt}
            isDownloadingReceipt={isDownloadingReceipt}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {isTrackingOpen && <TrackingModal {...{ setIsTrackingOpen, trackingInput, setTrackingInput, handleTrackOrder, isTrackingLoading, trackingError, trackingResult, isTrackingOpen }} />}
      </AnimatePresence>
      {/* ===== Landing Page Editor Modal ===== */}
      <AnimatePresence>
        {landingEditorProduct && (
          <LandingPageEditorModal
            landingEditorProduct={landingEditorProduct}
            setLandingEditorProduct={setLandingEditorProduct}
            copyLandingPageLink={copyLandingPageLink}
            saveLandingConfig={saveLandingConfig}
            isSavingLandingConfig={isSavingLandingConfig}
            landingEditorConfig={landingEditorConfig}
            setLandingEditorConfig={setLandingEditorConfig}
            handleLandingEditorImageUpload={handleLandingEditorImageUpload}
            landingPreviewTab={landingPreviewTab}
            setLandingPreviewTab={setLandingPreviewTab}
          />
        )}
      </AnimatePresence>

      {/* Dynamic Promo Popup Banner */}
      <AnimatePresence>
        {showPromoPopup && siteConfig?.promoPopupImage && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              transition={{ type: 'spring', damping: 25, stiffness: 350 }}
              className="bg-white rounded-3xl overflow-hidden shadow-2xl w-full max-w-md relative"
            >
              {/* Close Button */}
              <button
                onClick={() => {
                  setShowPromoPopup(false);
                  sessionStorage.setItem('promo_popup_shown', 'true');
                }}
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition-all z-10 hover:scale-105 active:scale-95 animate-pulse"
              >
                <X size={18} />
              </button>

              {/* Banner Image */}
              <div 
                className="relative w-full aspect-[4/5] cursor-pointer"
                onClick={() => {
                  if (siteConfig?.promoPopupLink) {
                    window.location.href = siteConfig.promoPopupLink;
                  }
                  setShowPromoPopup(false);
                  sessionStorage.setItem('promo_popup_shown', 'true');
                }}
              >
                <img 
                  src={siteConfig.promoPopupImage} 
                  alt="Special Offer" 
                  className="w-full h-full object-cover"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      </React.Suspense>
    </div>
  );
}
export default App;
