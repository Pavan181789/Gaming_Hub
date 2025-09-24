import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { db } from "../firebase/config";
import { collection, getDocs } from "firebase/firestore";
import ProductCard from "../components/ProductCard";
import { Search, Filter, X } from "lucide-react";
import { m } from "framer-motion";
import { useDispatch } from "react-redux";
import { addToCart } from "../redux/cartSlice";
import { useAuthState } from "react-firebase-hooks/auth";
import { auth } from "../firebase/config";

/**
 * Products component displays a complete product catalog with category sections
 * Features:
 * - Fetches products from Firestore database
 * - Organizes products by categories
 * - Provides advanced search and filtering functionality
 * - Implements "load more" pagination per category
 * - Uses animations for enhanced user experience
 * - Includes performance optimizations for authenticated users
 */
function Products() {
  // State management
  const [products, setProducts] = useState([]); // All products from database
  const [loading, setLoading] = useState(true); // Loading state for initial data fetch
  const [visibleCounts, setVisibleCounts] = useState({}); // Track number of visible products per category
  const [searchTerm, setSearchTerm] = useState(""); // User search input
  const [showFilters, setShowFilters] = useState(false); // Control filter panel visibility
  const location = useLocation();
  // Filter states
  const [filters, setFilters] = useState({
    priceRange: { min: "", max: "" },
    brands: [],
    types: [],
    origin: "",
    importStatus: "",
    warranty: false,
    guarantee: false,
    inStock: false
  });
  // Remember the type coming from the route so we can keep filtering
  // but avoid showing it as a user-applied filter chip
  const [initialTypeFromRoute, setInitialTypeFromRoute] = useState("");
  
  const [availableBrands, setAvailableBrands] = useState([]); // Available brands from products
  const [availableTypes, setAvailableTypes] = useState([]); // Available product types from products
  
  const dispatch = useDispatch(); // Redux dispatch for cart actions
  const [user] = useAuthState(auth); // Get authenticated user

  // Normalize type names used across the app
  const normalizeType = useCallback((t) => {
    const s = (t || '').toString().trim().toLowerCase();
    if (s === 'mouses' || s === 'mouse') return 'Mice';
    if (s === 'mice') return 'Mice';
    if (s === 'keyboard' || s === 'keyboards') return 'Keyboards';
    if (s === 'mousepad' || s === 'mousepads') return 'MousePads';
    return t || '';
  }, []);

  // Map legacy documents (per-category collections) to unified schema
  const mapLegacyDoc = useCallback((docSnap, typeOverride = '') => {
    const d = docSnap.data() || {};
    return {
      id: `legacy_${docSnap.id}`,
      name: d.Name || d.name || '',
      description: d.Description || d.description || '',
      brand: d.Brand || d.brand || '',
      price: d.Cost !== undefined ? parseFloat(d.Cost) : (d.price !== undefined ? parseFloat(d.price) : 0),
      image: d.thumbnail || d.image || '',
      // Default stock to 10 for legacy docs without a stock field so items are purchasable
      stock: d.stock !== undefined ? parseInt(d.stock, 10) : 10,
      mrp: d.MRP !== undefined ? parseFloat(d.MRP) : (d.mrp !== undefined ? parseFloat(d.mrp) : null),
      // IMPORTANT: prefer explicit typeOverride over potentially wrong category field
      type: normalizeType(typeOverride || d.category)
    };
  }, [normalizeType]);

  // UI-only label mapping: show 'Mouses' instead of internal 'Mice'
  const displayCategory = useCallback((cat) => {
    const s = (cat || '').toString().trim().toLowerCase();
    if (s === 'mice' || s === 'mouse' || s === 'mouses') return 'Mouses';
    if (s === 'mousepads' || s === 'mousepad') return 'MousePads';
    return cat;
  }, []);

  /**
   * Fetch all products from Firestore on component mount
   * Uses caching to minimize database reads and improve performance
   */
  useEffect(() => {
    // Apply initial type filter from query param
    const params = new URLSearchParams(location.search);
    const initialType = params.get('type');
    if (initialType && !filters.types.includes(initialType)) {
      setFilters(prev => ({
        ...prev,
        types: [initialType]
      }));
      setInitialTypeFromRoute(initialType);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        // Check for cached product data
        const cachedProducts = sessionStorage.getItem('products_cache');
        const lastFetchTime = sessionStorage.getItem('products_fetch_time');
        const now = Date.now();
        
        // Clear cache if user authentication state changes
        // This ensures we're not using potentially stale data
        const authStateKey = user ? `auth_${user.uid}` : 'no_auth';
        const lastAuthState = sessionStorage.getItem('last_auth_state');
        
        // Determine if we need to bypass cache due to auth state change
        const authStateChanged = lastAuthState !== authStateKey;
        
        // Update the authentication state tracker
        sessionStorage.setItem('last_auth_state', authStateKey);
        
        // Use cache if available, less than 5 minutes old, and auth state hasn't changed.
        // IMPORTANT: If a route type is specified (?type=...), bypass cache to ensure fresh, section-specific results.
        if (!initialTypeFromRoute && cachedProducts && lastFetchTime && 
            (now - parseInt(lastFetchTime)) < 5 * 60 * 1000 && 
            !authStateChanged) {
          const cached = JSON.parse(cachedProducts);
          if (Array.isArray(cached) && cached.length > 0) {
            setProducts(cached);
            setLoading(false);
            return;
          } else {
            console.warn('Cached products are empty; fetching fresh data.');
          }
        }
        
        

        // Helper: fetch from legacy per-category collections, optionally filtered by route type
        const fetchFromLegacy = async () => {
          console.warn('Falling back to legacy collections...');
          // Build list of collections
          let collectionsToFetch = [
            { name: 'Mouses', type: 'Mice' },
            { name: 'KeyBoards', type: 'Keyboards' },
            { name: 'MousePads', type: 'MousePads' }
          ];
          // If a specific type came from the route, fetch only its collection for speed and clarity
          const t = (initialTypeFromRoute || '').toString().trim().toLowerCase();
          if (t) {
            if (t === 'mice' || t === 'mouse' || t === 'mouses') {
              collectionsToFetch = [{ name: 'Mouses', type: 'Mice' }];
            } else if (t === 'keyboards' || t === 'keyboard') {
              collectionsToFetch = [{ name: 'KeyBoards', type: 'Keyboards' }];
            } else if (t === 'mousepads' || t === 'mousepad') {
              collectionsToFetch = [{ name: 'MousePads', type: 'MousePads' }];
            }
          }

          const results = [];
          for (const col of collectionsToFetch) {
            try {
              const snap = await getDocs(collection(db, col.name));
              if (snap && snap.docs) {
                results.push(...snap.docs.map((d) => mapLegacyDoc(d, col.type)));
              }
            } catch (e) {
              console.error(`Failed to fetch legacy collection ${col.name}:`, e);
            }
          }
          return results;
        };

        // Fetch from database if cache is missing, outdated, or auth state changed
        console.log("Fetching fresh products data...", { authStateKey, isAuthenticated: !!user });
        const querySnapshot = await getDocs(collection(db, "products"));

        

        // If we have valid docs in the unified products collection, use them.
        let productsArray = [];
        if (querySnapshot && Array.isArray(querySnapshot.docs) && querySnapshot.docs.length > 0) {
          productsArray = querySnapshot.docs.map((doc) => {
            const data = doc.data() || {};
            // Handle both unified and legacy-like fields inside the products collection
            return {
              id: doc.id,
              name: data.name || data.Name || '',
              description: data.description || data.Description || '',
              brand: data.brand || data.Brand || '',
              price: data.price !== undefined ? parseFloat(data.price) : (data.Cost !== undefined ? parseFloat(data.Cost) : 0),
              image: data.image || data.thumbnail || '',
              stock: data.stock !== undefined ? parseInt(data.stock, 10) : 10,
              mrp: data.mrp !== undefined ? parseFloat(data.mrp) : (data.MRP !== undefined ? parseFloat(data.MRP) : null),
              type: normalizeType(data.type || data.category)
            };
          });
        } else {
          console.warn('No docs found in collection "products". Falling back to legacy collections.');
          // Try capitalized 'Products' (common mistake)
          try {
            const altSnap = await getDocs(collection(db, 'Products'));
            if (altSnap && altSnap.docs && altSnap.docs.length > 0) {
              productsArray = altSnap.docs.map((d) => {
                const data = d.data() || {};
                return {
                  id: d.id, // keep original id (no legacy_ prefix)
                  name: data.name || data.Name || '',
                  description: data.description || data.Description || '',
                  brand: data.brand || data.Brand || '',
                  price: data.price !== undefined ? parseFloat(data.price) : (data.Cost !== undefined ? parseFloat(data.Cost) : 0),
                  image: data.image || data.thumbnail || '',
                  stock: data.stock !== undefined ? parseInt(data.stock, 10) : 10,
                  mrp: data.mrp !== undefined ? parseFloat(data.mrp) : (data.MRP !== undefined ? parseFloat(data.MRP) : null),
                  type: normalizeType(data.type || data.category)
                };
              });
            } else {
              productsArray = await fetchFromLegacy();
            }
          } catch (e) {
            console.warn('Failed reading capitalized collection "Products"; continuing to legacy fallback.', e);
            productsArray = await fetchFromLegacy();
          }
        }

        // If a specific type is requested via route, also fetch that legacy collection and merge
        const routeType = (initialTypeFromRoute || '').toString().trim();
        if (routeType) {
          const t = routeType.toLowerCase();
          let col = null, normType = '';
          if (t === 'mice' || t === 'mouse' || t === 'mouses') {
            col = 'Mouses'; normType = 'Mice';
          } else if (t === 'keyboards' || t === 'keyboard') {
            col = 'KeyBoards'; normType = 'Keyboards';
          } else if (t === 'mousepads' || t === 'mousepad') {
            col = 'MousePads'; normType = 'MousePads';
          }
          if (col) {
            try {
              const snap = await getDocs(collection(db, col));
              const legacyItems = (snap.docs || []).map(d => mapLegacyDoc(d, normType));
              // Merge and de-duplicate by id
              const mapById = new Map();
              [...productsArray, ...legacyItems].forEach(p => {
                mapById.set(p.id, p);
              });
              productsArray = Array.from(mapById.values());
            } catch (e) {
              console.warn(`Failed to merge route-specific legacy collection ${col}:`, e);
            }
          }
        }

        // Update state and cache the results (even if empty, to avoid refetch loops)
        setProducts(productsArray);
        sessionStorage.setItem('products_cache', JSON.stringify(productsArray));
        sessionStorage.setItem('products_fetch_time', now.toString());
        console.log(`Successfully loaded ${productsArray.length} products`);
      
      } catch (error) {
        console.error("Error fetching products from 'products' collection:", error);
        // Try legacy as a fallback when the main collection read fails (e.g., rules)
        try {
          const legacy = await (async () => {
            // replicate helper here by quick inline call
            let collectionsToFetch = [
              { name: 'Mouses', type: 'Mice' },
              { name: 'KeyBoards', type: 'Keyboards' },
              { name: 'MousePads', type: 'MousePads' }
            ];
            const t = (initialTypeFromRoute || '').toString().trim().toLowerCase();
            if (t) {
              if (t === 'mice' || t === 'mouse' || t === 'mouses') {
                collectionsToFetch = [{ name: 'Mouses', type: 'Mice' }];
              } else if (t === 'keyboards' || t === 'keyboard') {
                collectionsToFetch = [{ name: 'KeyBoards', type: 'Keyboards' }];
              } else if (t === 'mousepads' || t === 'mousepad') {
                collectionsToFetch = [{ name: 'MousePads', type: 'MousePads' }];
              }
            }
            const results = [];
            for (const col of collectionsToFetch) {
              try {
                const snap = await getDocs(collection(db, col.name));
                if (snap && snap.docs) {
                  results.push(...snap.docs.map((d) => ({
                    id: `legacy_${d.id}`,
                    ...mapLegacyDoc(d, col.type)
                  })));
                }
              } catch (e) {
                console.error(`Failed to fetch legacy collection ${col.name}:`, e);
              }
            }
            return results;
          })();
          setProducts(legacy);
          sessionStorage.setItem('products_cache', JSON.stringify(legacy));
          sessionStorage.setItem('products_fetch_time', Date.now().toString());
        } catch (fallbackErr) {
          console.error('Legacy fallback failed:', fallbackErr);
          // Fallback to cached data if available when everything fails
          const cachedProducts = sessionStorage.getItem('products_cache');
          if (cachedProducts) {
            console.log("Using cached products as fallback after fetch error");
            setProducts(JSON.parse(cachedProducts));
          } else {
            console.log("No cache available for fallback, showing empty products list");
            setProducts([]);
          }
        }
      } finally {
        // Always set loading to false, regardless of success/failure
        setLoading(false);
      }
    };
    
    // When switching sections (type changes), proactively clear stale cache
    if (initialTypeFromRoute) {
      sessionStorage.removeItem('products_cache');
      sessionStorage.removeItem('products_fetch_time');
    }
    fetchProducts();
    
    // Cleanup function to avoid memory leaks
    return () => {
      // Any cleanup code if needed
    };
  }, [user, initialTypeFromRoute, normalizeType, mapLegacyDoc]); // Re-fetch when auth/state or helpers change

  /**
   * Extract unique brands and types from products
   * Updates availableBrands and availableTypes state
   */
  useEffect(() => {
    if (products.length > 0) {
      const brands = [...new Set(products.map(p => p.brand).filter(Boolean))];
      const types = [...new Set(products.map(p => p.type).filter(Boolean))];
      setAvailableBrands(brands);
      setAvailableTypes(types);
    }
  }, [products]);

  /**
   * Handle filter changes
   * @param {string} filterType - Type of filter being changed
   * @param {any} value - New value for the filter
   */
  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  /**
   * Reset all filters to their default state
   */
  const resetFilters = () => {
    setFilters({
      priceRange: { min: "", max: "" },
      brands: [],
      types: [],
      origin: "",
      importStatus: "",
      warranty: false,
      guarantee: false,
      inStock: false
    });
  };

  /**
   * Dynamic category list derived from product types in Firestore.
   * This will automatically support types like "KeyBoards", "MousePads", etc.
   * Adds an "Uncategorized" section if any product is missing a type.
   */
  const categoriesOrder = useMemo(() => {
    const types = [...new Set(products.map(p => p.type).filter(Boolean))];
    types.sort();
    const hasUncategorized = products.some(p => !p.type);
    return hasUncategorized ? [...types, "Uncategorized"] : types;
  }, [products]);

  /**
   * Generate categorized products for display
   * Applies search filter and all other filters if they exist
   * Ensures price values are properly converted to numbers
   * Memoized to prevent recalculation on every render
   */
  const categorizedProducts = useMemo(() => {
    // Process product data to ensure consistent data types
    const processedProducts = products.map(product => ({
      ...product,
      price: typeof product.price === 'string' ? parseFloat(product.price) : product.price,
      originalPrice: product.originalPrice ? 
        (typeof product.originalPrice === 'string' ? parseFloat(product.originalPrice) : product.originalPrice) 
        : null,
      stock: typeof product.stock === 'string' ? parseInt(product.stock, 10) : product.stock,
    }));

    return categoriesOrder.map((category) => ({
      category,
      items: processedProducts.filter((product) => {
        // Ensure product belongs to the current category (or uncategorized)
        if (category === 'Uncategorized') {
          if (product.type) return false;
        } else if ((product.type || '').toString().trim().toLowerCase() !== (category || '').toString().trim().toLowerCase()) {
          return false;
        }

        // Apply price range filter
        if (filters.priceRange.min && product.price < parseFloat(filters.priceRange.min)) return false;
        if (filters.priceRange.max && product.price > parseFloat(filters.priceRange.max)) return false;

        // Apply brand filter
        if (filters.brands.length > 0 && !filters.brands.includes(product.brand)) return false;

        // Apply type filter (case-insensitive)
        if (filters.types.length > 0) {
          const normalizedSelected = filters.types.map(t => (t || '').toString().trim().toLowerCase());
          const productTypeNorm = (product.type || '').toString().trim().toLowerCase();
          if (!normalizedSelected.includes(productTypeNorm)) return false;
        }

        // Apply origin filter
        if (filters.origin && product.origin !== filters.origin) return false;

        // Apply import status filter
        if (filters.importStatus) {
          const isImported = product.importDetails?.isImported;
          if (filters.importStatus === 'imported' && !isImported) return false;
          if (filters.importStatus === 'local' && isImported) return false;
        }

        // Apply warranty filter
        if (filters.warranty && !product.warranty?.available) return false;

        // Apply guarantee filter
        if (filters.guarantee && !product.guarantee?.available) return false;

        // Apply stock filter
        if (filters.inStock && product.stock <= 0) return false;

        // If searchTerm is empty, include the product
        if (searchTerm === "") {
          return true;
        }

        // Prepare searchTerm for case-insensitive comparison
        const term = searchTerm.toLowerCase();

        // Check various product fields for a match
        if (product.name?.toLowerCase().includes(term)) return true;
        if (product.description?.toLowerCase().includes(term)) return true;
        if (product.brand?.toLowerCase().includes(term)) return true;
        if (product.slug?.toLowerCase().includes(term)) return true;
        if (product.origin?.toLowerCase().includes(term)) return true;
        if (product.additionalInfo?.toLowerCase().includes(term)) return true;
        if (product.tags?.some(tag => tag.toLowerCase().includes(term))) return true;

        if (product.warranty?.available) {
          if (product.warranty.details?.toLowerCase().includes(term)) return true;
          if (product.warranty.period?.toLowerCase().includes(term)) return true;
        }

        if (product.guarantee?.available) {
          if (product.guarantee.details?.toLowerCase().includes(term)) return true;
          if (product.guarantee.period?.toLowerCase().includes(term)) return true;
        }

        if (product.importDetails?.isImported) {
          if (product.importDetails.country?.toLowerCase().includes(term)) return true;
          if (product.importDetails.deliveryNote?.toLowerCase().includes(term)) return true;
        }
        
        return false;
      }),
    }));
  }, [products, searchTerm, categoriesOrder, filters]);

  /**
   * Handles loading more products for a specific category
   * @param {string} category - The category to load more products for
   */
  const handleLoadMore = useCallback((category) => {
    setVisibleCounts((prevCounts) => ({
      ...prevCounts,
      [category]: (prevCounts[category] || 4) + 4, // Load 4 more items each time
    }));
  }, []);

  /**
   * Handles adding a product to the cart
   * Dispatches Redux action with product ID and quantity
   * @param {Object} product - The product to add to cart
   */
  const handleAddToCart = useCallback((product) => {
    dispatch(addToCart({
      productId: product.id,
      quantity: 1
    }));
  }, [dispatch]);

  // Show loading spinner while fetching products
  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-500"></div>
      </div>
    );
  }

  // Compute active user-applied filters count, excluding the route's initial type-only case
  const getActiveUserFilterCount = () => {
    let count = 0;
    // price range
    if (filters.priceRange.min) count++;
    if (filters.priceRange.max) count++;
    // brands
    count += Array.isArray(filters.brands) ? filters.brands.length : 0;
    // types: exclude when it's exactly the initial type from route and no others
    if (Array.isArray(filters.types)) {
      const types = filters.types;
      const isOnlyInitialType = types.length === 1 && (
        (types[0] || '').toString().trim().toLowerCase() === (initialTypeFromRoute || '').toString().trim().toLowerCase()
      );
      if (!isOnlyInitialType) count += types.length;
    }
    // origin & import status
    if (filters.origin) count++;
    if (filters.importStatus) count++;
    // boolean toggles
    if (filters.warranty) count++;
    if (filters.guarantee) count++;
    if (filters.inStock) count++;
    return count;
  };

  const activeUserFilterCount = getActiveUserFilterCount();

  // Category-specific banner URLs
  const getCategoryBanner = (cat) => {
    const s = (cat || '').toString().trim().toLowerCase();
    if (s === 'mice' || s === 'mouse' || s === 'mouses') {
      return 'https://assets2.razerzone.com/images/pnx.assets/2baf870643805983cba147cf028ca17e/customs-featured-pubg-1300x600.webp';
    }
    if (s === 'keyboards' || s === 'keyboard') {
      return 'https://assets2.razerzone.com/images/pnx.assets/7bc4fdadfb8103e25f73618f5c4f8e42/kv-hero-desktop.webp';
    }
    if (s === 'mousepads' || s === 'mousepad') {
      return 'https://assets3.razerzone.com/uYyj-_M_wbZDr8TmgyThdRYbTOM=/1500x1000/https%3A%2F%2Fmedias-p1.phoenix.razer.com%2Fsys-master-phoenix-images-container%2Fh7b%2Fh71%2F9917025779742%2F250603-hyperflux-v2-hard-2-1500x1000-1.jpg';
    }
    // Fallback: use mouse banner
    return 'https://assets2.razerzone.com/images/pnx.assets/2baf870643805983cba147cf028ca17e/customs-featured-pubg-1300x600.webp';
  };

  return (
    <m.div
      initial={{ opacity: 0, y: 50 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeInOut" }}
      className="container mx-auto px-4 py-8 bg-black text-green-400"
    >
      {/* Page Title */}
      <h1 className="text-4xl font-extrabold mb-8 text-green-400 text-center drop-shadow-[0_0_10px_rgba(0,255,128,0.8)]">
        Our Premium Collection
      </h1>

      {/* Search and Filter Section */}
      <div className="mb-8 space-y-4">
        {/* Search Bar with Filter Toggle */}
        <div className="flex gap-4">
          <div className="flex-grow relative">
            <input
              type="text"
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full p-4 pr-12 text-gray-900 border border-gray-300 rounded-lg bg-white shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <Search
              className="absolute right-4 top-1/2 transform -translate-y-1/2 text-gray-400"
              size={20}
            />
          </div>
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg shadow-sm transition-colors ${
            showFilters
              ? 'bg-blue-600 text-white hover:bg-blue-700'
              : 'bg-white border border-gray-300 hover:bg-gray-50'
          }`}
        >
          <Filter size={20} />
          <span>Filters</span>
          {/* Show active filters count (excluding the route-applied type) */}
          {activeUserFilterCount > 0 && (
            <span className="ml-1 bg-white text-blue-600 px-2 py-0.5 rounded-full text-sm">
              {activeUserFilterCount}
            </span>
          )}
        </button>
      {/* Active Filters Display - hidden when only the route-applied type is active */}
      {activeUserFilterCount > 0 && (
        <div className="flex flex-wrap gap-2 p-4 bg-white rounded-lg shadow-sm border border-gray-200">
          {Object.entries(filters).map(([key, value]) => {
            if (key === 'priceRange' && (value.min || value.max)) {
              return (
                <div key={key} className="flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-1 rounded-full">
                  <span>Price: {value.min ? `₹${value.min}` : 'Min'} - {value.max ? `₹${value.max}` : 'Max'}</span>
                  <button
                    onClick={() => handleFilterChange('priceRange', { min: "", max: "" })}
                    className="text-blue-700 hover:text-blue-900"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            }
            if (Array.isArray(value) && value.length > 0) {
              // Skip showing the route-applied single type chip
              const itemsToShow = key === 'types' && value.length === 1 && (
                (value[0] || '').toString().trim().toLowerCase() === (initialTypeFromRoute || '').toString().trim().toLowerCase()
              ) ? [] : value;
              return itemsToShow.map(item => (
                <div key={`${key}-${item}`} className="flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-1 rounded-full">
                  <span>{key === 'brands' ? 'Brand' : 'Type'}: {displayCategory(item)}</span>
                  <button
                    onClick={() => handleFilterChange(key, value.filter(v => v !== item))}
                    className="text-blue-700 hover:text-blue-900"
                  >
                    <X size={16} />
                  </button>
                </div>
              ));
            }
            if (typeof value === 'string' && value) {
              return (
                <div key={key} className="flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-1 rounded-full">
                  <span>{key === 'origin' ? 'Origin' : 'Import'}: {value}</span>
                  <button
                    onClick={() => handleFilterChange(key, "")}
                    className="text-blue-700 hover:text-blue-900"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            }
            if (typeof value === 'boolean' && value) {
              return (
                <div key={key} className="flex items-center gap-2 bg-blue-50 text-blue-700 px-3 py-1 rounded-full">
                  <span>{key === 'warranty' ? 'With Warranty' : key === 'guarantee' ? 'With Guarantee' : 'In Stock'}</span>
                  <button
                    onClick={() => handleFilterChange(key, false)}
                    className="text-blue-700 hover:text-blue-900"
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            }
            return null;
          })}
          <button
            onClick={resetFilters}
            className="text-sm text-blue-600 hover:text-blue-800 underline"
          >
            Clear All
          </button>
        </div>
      )}
      {/* Filter Panel */}
      {showFilters && (
        <m.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="bg-white p-6 rounded-lg shadow-lg border border-gray-200"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Price Range */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Price Range</label>
                <div className="flex gap-2">
                  <div className="flex-grow">
                    <input
                      type="number"
                      placeholder="Min"
                      value={filters.priceRange.min}
                      onChange={(e) => handleFilterChange('priceRange', { ...filters.priceRange, min: e.target.value })}
                      className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                  <div className="flex-grow">
                    <input
                      type="number"
                      placeholder="Max"
                      value={filters.priceRange.max}
                      onChange={(e) => handleFilterChange('priceRange', { ...filters.priceRange, max: e.target.value })}
                      className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Brands */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Brands</label>
                <div className="max-h-40 overflow-y-auto space-y-2">
                  {availableBrands.map(brand => (
                    <label key={brand} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded">
                      <input
                        type="checkbox"
                        checked={filters.brands.includes(brand)}
                        onChange={(e) => {
                          const newBrands = e.target.checked
                            ? [...filters.brands, brand]
                            : filters.brands.filter(b => b !== brand);
                          handleFilterChange('brands', newBrands);
                        }}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">{brand}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Product Types */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Product Types</label>
                <div className="max-h-40 overflow-y-auto space-y-2">
                  {availableTypes.map(type => (
                    <label key={type} className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded">
                      <input
                        type="checkbox"
                        checked={filters.types.includes(type)}
                        onChange={(e) => {
                          const newTypes = e.target.checked
                            ? [...filters.types, type]
                            : filters.types.filter(t => t !== type);
                          handleFilterChange('types', newTypes);
                        }}
                        className="rounded text-blue-600 focus:ring-blue-500"
                      />
                      <span className="text-sm text-gray-700">{displayCategory(type)}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Origin */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Origin</label>
                <input
                  type="text"
                  placeholder="Country of origin"
                  value={filters.origin}
                  onChange={(e) => handleFilterChange('origin', e.target.value)}
                  className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              {/* Import Status */}
              <div className="bg-gray-50 p-4 rounded-lg">
                <label className="block text-sm font-medium text-gray-700 mb-2">Import Status</label>
                <select
                  value={filters.importStatus}
                  onChange={(e) => handleFilterChange('importStatus', e.target.value)}
                  className="w-full p-2 border rounded focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">All Products</option>
                  <option value="imported">Imported Products</option>
                  <option value="local">Local Products</option>
                </select>
              </div>

              {/* Additional Filters */}
              <div className="bg-gray-50 p-4 rounded-lg space-y-4">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Additional Filters</h3>
                <label className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded">
                  <input
                    type="checkbox"
                    checked={filters.warranty}
                    onChange={(e) => handleFilterChange('warranty', e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">With Warranty</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded">
                  <input
                    type="checkbox"
                    checked={filters.guarantee}
                    onChange={(e) => handleFilterChange('guarantee', e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">With Guarantee</span>
                </label>

                <label className="flex items-center space-x-2 cursor-pointer hover:bg-gray-100 p-2 rounded">
                  <input
                    type="checkbox"
                    checked={filters.inStock}
                    onChange={(e) => handleFilterChange('inStock', e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500"
                  />
                  <span className="text-sm text-gray-700">In Stock Only</span>
                </label>
              </div>
            </div>
          </m.div>
        )}
      </div>

      {/* Product Categories */}
      {categorizedProducts.map(({ category, items }, index) => {
        // Get visible items based on current count or default to 4
        const visibleItems = items.slice(0, visibleCounts[category] || 4);

        // Skip empty categories
        if (items.length === 0) return null;

        return (
          <div
            key={category}
            className="mb-8 bg-white shadow-lg rounded-lg overflow-hidden transition-shadow duration-300 hover:shadow-2xl"
          >
            {/* Category Banner */}
            <div className="relative h-50 overflow-hidden">
              <img
                src={getCategoryBanner(category)}
                alt={`${category} banner`}
                className="w-full h-full object-cover transition-transform duration-300 transform hover:scale-105"
                loading="lazy"
              />

              <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black opacity-50"></div>
              <h2 className="absolute bottom-4 left-4 text-2xl font-bold text-white capitalize">
                {displayCategory(category)}
              </h2>
            </div>

            {/* Products Grid */}
            <div className="p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                {visibleItems.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
              
              {/* Show More button - only display when there are more than 4 items and not all items are shown */}
              {items.length > 4 && !(visibleCounts[category] >= items.length) && (
                <div className="flex justify-center mt-8">
                  <m.button
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    className="bg-blue-600 text-white px-8 py-3 rounded-lg hover:bg-blue-700 transition-all duration-300 flex items-center gap-2 font-medium shadow-md"
                    onClick={() => handleLoadMore(category)}
                  >
                    <span>Show More {category}</span>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                  </m.button>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* No Results Message */}
      {products.length === 0 && (
        <div className="text-center text-gray-600 mt-8">
          <p className="text-xl">No products found matching your search.</p>
        </div>
      )}
    </m.div>
  );
}

export default Products;
