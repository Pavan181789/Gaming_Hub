import React, { useEffect, useState, useCallback } from "react";
import { db } from "../firebase/config";
import { collection, getDocs } from "firebase/firestore";
import ProductCard from "../components/ProductCard";
import { Link } from "react-router-dom"; 
import { m } from "framer-motion"; 
import { useDispatch } from "react-redux";
import { addToCart } from "../redux/cartSlice";
import { useContentLoader } from "../hooks/useContentLoader";

/**
 * Home Page Component
 * 
 * The main landing page for the shop featuring:
 * - Dynamic banner system with slideshow capabilities (preloaded for optimal performance)
 * - Featured products section (preloaded to ensure instant display)
 * - Call to action for product exploration
 * - Enhanced loading states and error handling
 * 
 * Uses preloaded data from the content loader hook for instant rendering
 * Falls back to fresh data fetching if preloaded data is unavailable
 * 
 * @returns {JSX.Element} The Home page component
 */
function Home() {
  // Clickable image banner (replace with your image URL and destination link)
  const IMAGE_URL = 'https://assets2.razerzone.com/images/pnx.assets/198bd6c583f423643ccb236d0ee4a747/razer-bundles-homepage-mobile2x.webp';
  // If you want the exact image you referenced, share the direct image URL and I will replace this.
  const BANNER_LINK = '/products'; // replace with '/store/razer-bundles' if you add that route, or any external URL
  const [products, setProducts] = useState([]);
  const [isLoadingFresh, setIsLoadingFresh] = useState(false);
  const dispatch = useDispatch();
  
  // Get preloaded data from the content loader
  const { getCachedData, preloadedData } = useContentLoader();

  useEffect(() => {
    /**
     * Fetches products marked to be shown on the home page
     * First tries to use preloaded data, then falls back to fresh fetch if needed
     */
    const initializeProducts = async () => {
      try {
        // Try to get preloaded products first
        const cachedProducts = getCachedData('products');
        
        if (cachedProducts && cachedProducts.length > 0) {
          console.log('✅ Using preloaded products data');
          setProducts(cachedProducts);
          return;
        }
        
        // Fallback: fetch fresh data if preloaded data is not available
        console.log('🔄 Fetching fresh products data...');
        setIsLoadingFresh(true);
        
        const productsCol = collection(db, "products");
        const productSnapshot = await getDocs(productsCol);

        const normalizeType = (t) => {
          const s = (t || '').toString().trim().toLowerCase();
          if (s === 'mouses' || s === 'mouse') return 'Mice';
          if (s === 'mice') return 'Mice';
          if (s === 'keyboard' || s === 'keyboards') return 'Keyboards';
          if (s === 'mousepad' || s === 'mousepads') return 'MousePads';
          return t || '';
        };

        const mapLegacyDoc = (docSnap, typeOverride = '') => {
          const d = docSnap.data() || {};
          return {
            id: `legacy_${docSnap.id}`,
            name: d.Name || d.name || '',
            description: d.Description || d.description || '',
            brand: d.Brand || d.brand || '',
            price: d.Cost !== undefined ? parseFloat(d.Cost) : (d.price !== undefined ? parseFloat(d.price) : 0),
            image: d.thumbnail || d.image || '',
            stock: d.stock !== undefined ? parseInt(d.stock, 10) : 10,
            mrp: d.MRP !== undefined ? parseFloat(d.MRP) : (d.mrp !== undefined ? parseFloat(d.mrp) : null),
            type: normalizeType(d.category || typeOverride)
          };
        };

        let productList = [];
        if (productSnapshot && productSnapshot.docs && productSnapshot.docs.length > 0) {
          productList = productSnapshot.docs.map((doc) => {
            const data = doc.data() || {};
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
          console.warn('No docs in products collection. Falling back to legacy collections');
          const results = [];
          // Try capitalized 'Products' first (common mistake)
          try {
            const altSnap = await getDocs(collection(db, 'Products'));
            if (altSnap && altSnap.docs && altSnap.docs.length > 0) {
              results.push(...altSnap.docs.map((d) => mapLegacyDoc(d)));
            }
          } catch (e) {
            console.warn('Failed to read capitalized collection "Products"; will continue to legacy collections', e);
          }

          if (results.length === 0) {
            const collectionsToFetch = [
              { name: 'Mouses', type: 'Mice' },
              { name: 'KeyBoards', type: 'Keyboards' },
              { name: 'MousePads', type: 'MousePads' }
            ];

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
          }
          productList = results;
        }

        // Show all products on Home as per requirements
        setProducts(productList);
        console.log('✅ Fresh products data loaded');
        
      } catch (error) {
        console.error("❌ Error initializing products:", error);
        // Set empty array to prevent loading state from hanging
        setProducts([]);
      } finally {
        setIsLoadingFresh(false);
      }
    };
    
    initializeProducts();
  }, [getCachedData]);

  // Monitor preloaded data changes and update products when available
  useEffect(() => {
    const preloadedProducts = preloadedData?.products;
    if (preloadedProducts && preloadedProducts.length > 0 && products.length === 0) {
      console.log('📦 Updating with newly preloaded products');
      setProducts(preloadedProducts);
    }
  }, [preloadedData, products.length]);

  /**
   * Handles adding a product to the cart with enhanced error handling
   * @param {Object} product - The product to add to cart
   */
  const handleAddToCart = useCallback((product) => {
    try {
      dispatch(addToCart({
        productId: product.id,
        quantity: 1
      }));
    } catch (error) {
      console.error('❌ Error adding product to cart:', error);
    }
  }, [dispatch]);

  return (
    <m.div
      initial={{ opacity: 0, y: 50 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ duration: 0.6, ease: "easeInOut" }} 
      className="container mx-auto px-4 py-8 bg-neutral-950 min-h-screen text-neutral-100"
    >
      {/* Clickable Image Banner (replaces video) */}
      <section className="relative w-full h-60 md:h-[48rem] overflow-hidden rounded-2xl mb-8">
        <Link to={BANNER_LINK} aria-label="Shop Now banner">
          <img
            src={IMAGE_URL}
            alt="Promotional banner"
            className="absolute inset-0 w-full h-full object-cover object-bottom"
            loading="eager"
          />
          <div className="absolute inset-0 bg-black/30" />
          <div className="relative z-10 h-80 md:h-[28rem] flex flex-col items-center justify-center text-center px-4 translate-y-3 md:translate-y-6">
            <div className="px-4 py-3 rounded-xl bg-black/35 backdrop-blur-sm inline-block">
              <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
                Welcome to PixelCrafts
              </h1>
              <p className="mt-2 text-base md:text-xl text-gray-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.6)]">
                Premium gear for Mouses, Keyboards, MousePads
              </p>
            </div>
            <div className="mt-4">
              <span className="inline-block bg-accent-500 hover:bg-accent-600 text-white px-6 py-3 rounded-lg font-semibold text-base md:text-lg transition-colors shadow-lg">
                Shop Now
              </span>
            </div>
          </div>
        </Link>
      </section>

      {/* Category Bar */}
      <div className="mb-6">
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/products" className="px-4 py-2 rounded-full bg-neutral-800 text-gray-100 hover:bg-neutral-700 transition">All</Link>
          <Link to="/products?type=Keyboards" className="px-4 py-2 rounded-full bg-neutral-800 text-gray-100 hover:bg-neutral-700 transition">Keyboards</Link>
          <Link to="/products?type=Mice" className="px-4 py-2 rounded-full bg-neutral-800 text-gray-100 hover:bg-neutral-700 transition">Mouses</Link>
          <Link to="/products?type=MousePads" className="px-4 py-2 rounded-full bg-neutral-800 text-gray-100 hover:bg-neutral-700 transition">MousePads</Link>
        </div>
      </div>

      {/* All Products Section */}
      <div className="mb-8">
        <m.h2
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="text-3xl font-bold text-white mb-6 text-center"
        >
          All Products
        </m.h2>
        
        {/* Loading state for fresh data fetch */}
        {isLoadingFresh && products.length === 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[...Array(6)].map((_, index) => (
              <div key={index} className="bg-white rounded-lg shadow-md p-4 animate-pulse">
                <div className="w-full h-48 bg-gray-200 rounded-lg mb-4"></div>
                <div className="h-4 bg-gray-200 rounded mb-2"></div>
                <div className="h-4 bg-gray-200 rounded w-2/3 mb-2"></div>
                <div className="h-6 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        )}
        
        {/* Products grid with enhanced animations */}
        {products.length > 0 && (
          <m.div 
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, staggerChildren: 0.1 }}
          >
            {products.map((product, index) => (
              <m.div
                key={product.id}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
              >
                <ProductCard 
                  product={product} 
                  onAddToCart={handleAddToCart}
                />
              </m.div>
            ))}
          </m.div>
        )}
        
        {/* No products fallback */}
        {!isLoadingFresh && products.length === 0 && (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-12"
          >
            <div className="text-gray-400 text-lg mb-4">
              🛍️ No featured products available at the moment
            </div>
            <Link to="/products" className="text-accent-400 hover:text-accent-300 font-medium">
              Browse all products →
            </Link>
          </m.div>
        )}
      </div>
      
      {/* Call to Action for Mobile with enhanced styling */}
      <m.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
        className="block md:hidden mt-12 mb-6 text-center"
      >
        <Link to="/products">
          <button className="animate-pulse bg-gradient-to-r from-accent-600 to-accent-400 text-white py-4 px-8 rounded-full shadow-lg transform transition duration-500 hover:scale-105 hover:shadow-xl font-semibold">
            ✨ Explore Our Complete Collection ✨
          </button>
        </Link>
      </m.div>
    </m.div>
  );
}

export default Home;
