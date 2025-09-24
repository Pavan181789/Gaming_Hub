import React, { useEffect } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Navbar from "./components/Navbar";
import { ToastContainer } from "react-toastify";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import ProductView from "./pages/ProductView";
import Cart from "./pages/Cart";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import UnifiedCheckout from "./pages/Checkout/UnifiedCheckout";
import Products from "./pages/Products";
import Mice from "./pages/Mice";
import LoadingScreen from "./components/LoadingScreen";
import ScrollToTop from "./components/ScrollToTop";
import { auth, db } from "./firebase/config";
import { onAuthStateChanged } from "firebase/auth";
import { useDispatch, useSelector } from "react-redux";
import { setUser, clearUser } from "./redux/userSlice";
import { setCartItems } from "./redux/cartSlice";
import { useContentLoader } from "./hooks/useContentLoader";
import "react-toastify/dist/ReactToastify.css";
import PasswordReset from './pages/PasswordReset'; 
import OrderSummary from './pages/OrderSummary';
import { HelmetProvider } from 'react-helmet-async';
import { LazyMotion, domAnimation } from "framer-motion";
import { doc, getDoc, setDoc } from 'firebase/firestore';

/**
 * Main application component with routing and providers setup
 * Features comprehensive content loading that waits for all critical assets
 * before displaying the website to ensure optimal user experience
 * 
 * @returns {JSX.Element} The main application component
 */
function App() {
  const dispatch = useDispatch();
  const cartItems = useSelector(state => state.cart.items);
  
  // Use the comprehensive content loader hook
  const {
    isLoading,
    loadingProgress,
    loadingStates,
    errors,
    markAuthLoaded,
    forceComplete
  } = useContentLoader();
  
  /**
   * Detects if the current visitor is a social media crawler/bot
   * Used to bypass loading screens for better SEO and link previews
   * 
   * @returns {boolean} True if the current user agent appears to be a bot
   */
  const isBotOrCrawler = () => {
    if (typeof window === 'undefined' || !window.navigator) return false;
    
    const botPatterns = [
      'googlebot', 'bingbot', 'yandex', 'baiduspider', 'twitterbot',
      'facebookexternalhit', 'linkedinbot', 'discordbot', 'slackbot',
      'telegrambot', 'whatsapp', 'line-podcast', 'skype', 'pinterest',
      'bot', 'spider', 'crawl'
    ];
    
    const userAgent = navigator.userAgent.toLowerCase();
    return botPatterns.some(pattern => userAgent.indexOf(pattern) !== -1);
  };

  // Load cart from Firestore for authenticated users
  const loadCartFromFirestore = async (uid) => {
    try {
      const cartDocRef = doc(db, 'users', uid, 'meta', 'cart');
      const cartDoc = await getDoc(cartDocRef);
      if (cartDoc.exists()) {
        const data = cartDoc.data();
        const items = Array.isArray(data.items) ? data.items : [];
        dispatch(setCartItems(items));
      }
    } catch (e) {
      console.warn('Failed to load cart:', e);
    }
  };

  // Save cart to Firestore for authenticated users
  const saveCartToFirestore = async (uid, items) => {
    try {
      const cartDocRef = doc(db, 'users', uid, 'meta', 'cart');
      await setDoc(cartDocRef, { items }, { merge: true });
    } catch (e) {
      console.warn('Failed to save cart:', e);
    }
  };

  // Handle authentication state changes
  useEffect(() => {
    // Skip loading screen for search engine bots and social media crawlers
    if (isBotOrCrawler()) {
      markAuthLoaded();
      return;
    }
    
    // Set up authentication state listener
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const { uid, email } = user; 
        dispatch(setUser({ uid, email }));
        await loadCartFromFirestore(uid);
      } else {
        dispatch(clearUser());
        dispatch(setCartItems([]));
      }
      
      // Mark authentication as loaded after a brief delay for smooth UX
      setTimeout(() => {
        markAuthLoaded();
      }, 500);
    });
    
    return unsubscribe;
  }, [dispatch, markAuthLoaded]);

  // Persist cart changes for logged-in users
  useEffect(() => {
    const currentUser = auth.currentUser;
    if (currentUser) {
      saveCartToFirestore(currentUser.uid, cartItems);
    }
  }, [cartItems]);

  // Emergency loading completion for development/testing
  useEffect(() => {
    // Add keyboard shortcut for emergency loading completion (Ctrl+Shift+L)
    const handleKeyPress = (event) => {
      if (event.ctrlKey && event.shiftKey && event.key === 'L') {
        console.log('🔧 Emergency loading completion triggered');
        forceComplete();
      }
    };
    
    if (process.env.NODE_ENV === 'development') {
      window.addEventListener('keydown', handleKeyPress);
      return () => window.removeEventListener('keydown', handleKeyPress);
    }
  }, [forceComplete]);

  // Show comprehensive loading screen with progress
  if (isLoading && !isBotOrCrawler()) {
    return (
      <LoadingScreen 
        message="Preparing your shopping experience"
        progress={loadingProgress}
        showTips={true}
        loadingStates={loadingStates}
        errors={errors}
      />
    );
  }

  return (
    <LazyMotion features={domAnimation}>
      <HelmetProvider>
          <Router>
            <ScrollToTop />
            <ToastContainer
              position="top-center"
              autoClose={3000}
              hideProgressBar={false}
              newestOnTop={true}
              closeOnClick
              rtl={false}
              pauseOnFocusLoss
              draggable
              pauseOnHover
              theme="colored"
              limit={3}
              icon={true}
              className="mt-16"
            />

            <div className="flex flex-col min-h-screen">
              <Navbar />
              <main className="flex-grow">
                <Routes>
                  <Route path="/" element={<Home />} />
                  <Route path="/products" element={<Products />} />
                  <Route path="/mice" element={<Mice />} />
                  <Route path="/product/:id" element={<ProductView />} />
                  <Route path="/cart" element={<Cart />} />
                  <Route path="/signin" element={<SignIn />} />
                  <Route path="/signup" element={<SignUp />} />
                  <Route path="/password-reset" element={<PasswordReset />} />
                  <Route path="/checkout" element={<UnifiedCheckout />} />
                  
                  {/* Post-checkout order summary page - displays order confirmation */}
                  {/* Accessible after successful payment with orderId and paymentId query parameters */}
                  <Route path="/summary" element={<OrderSummary />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </Router>
        </HelmetProvider>
      </LazyMotion>
  );
}

export default App;
