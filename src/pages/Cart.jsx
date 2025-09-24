import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { db } from '../firebase/config';
import { collection, getDocs } from 'firebase/firestore';
import { removeFromCart, updateQuantity } from '../redux/cartSlice';
import { Link } from 'react-router-dom';
import { m } from 'framer-motion';
import { ShoppingBag, Trash2, Plus, Minus, ChevronRight } from 'lucide-react';
import ProductCard from '../components/ProductCard';
// Auth imports commented out as they're not currently used
// import { useAuthState } from 'react-firebase-hooks/auth';
// import { auth } from '../firebase/config';

/**
 * Cart component that displays cart items and popular products recommendation
 */
function Cart() {
  const cartItems = useSelector(state => state.cart.items);
  const dispatch = useDispatch();
  const [products, setProducts] = useState([]);
  const [popularProducts, setPopularProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  // const [user] = useAuthState(auth); // Commented out since it's not being used

  useEffect(() => {
    /**
     * Fetches all products from Firestore to match with cart items
     * and also gets products that should be shown on home page (popular products)
     */
    const fetchProducts = async () => {
      try {
        const mapLegacyDoc = (snap, typeOverride = '') => {
          const d = snap.data() || {};
          return {
            id: snap.id,
            name: d.Name || d.name || '',
            description: d.Description || d.description || '',
            brand: d.Brand || d.brand || '',
            price: d.Cost !== undefined ? parseFloat(d.Cost) : (d.price !== undefined ? parseFloat(d.price) : 0),
            image: d.thumbnail || d.image || '',
            stock: d.stock !== undefined ? parseInt(d.stock, 10) : 10,
            mrp: d.MRP !== undefined ? parseFloat(d.MRP) : (d.mrp !== undefined ? parseFloat(d.mrp) : null),
            type: (d.type || d.category || typeOverride || '').toString()
          };
        };

        // 1) Try lowercase 'products'
        const pSnap = await getDocs(collection(db, 'products'));
        let list = [];
        if (pSnap && pSnap.docs && pSnap.docs.length > 0) {
          list = pSnap.docs.map(doc => {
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
              type: (data.type || data.category || '').toString()
            };
          });
        }

        // 2) Merge capitalized 'Products'
        try {
          const altSnap = await getDocs(collection(db, 'Products'));
          if (altSnap && altSnap.docs) {
            const altList = altSnap.docs.map(d => mapLegacyDoc(d));
            const byId = new Map(list.map(p => [p.id, p]));
            altList.forEach(p => byId.set(p.id, p));
            list = Array.from(byId.values());
          }
        } catch {}

        // 3) Merge legacy collections
        const legacyCols = [
          { name: 'Mouses', type: 'Mice' },
          { name: 'KeyBoards', type: 'Keyboards' },
          { name: 'MousePads', type: 'MousePads' }
        ];
        for (const col of legacyCols) {
          try {
            const snap = await getDocs(collection(db, col.name));
            if (snap && snap.docs) {
              const mapped = snap.docs.map(d => mapLegacyDoc(d, col.type));
              const byId = new Map(list.map(p => [p.id, p]));
              mapped.forEach(p => byId.set(p.id, p));
              list = Array.from(byId.values());
            }
          } catch {}
        }

        setProducts(list);
        // Popular products fallback: just pick first few
        setPopularProducts(list.slice(0, 8));
        setLoading(false);
      } catch (error) {
        console.error('Error fetching products:', error);
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  /**
   * Removes an item from the cart
   * @param {string} productId - The ID of the product to remove
   */
  const handleRemove = (productId) => {
    dispatch(removeFromCart(productId));
  };

  /**
   * Updates the quantity of an item in the cart
   * @param {string} productId - The ID of the product to update
   * @param {number} quantity - The new quantity
   */
  const handleQuantityChange = (productId, quantity) => {
    if (quantity < 1) return;
    dispatch(updateQuantity({ productId, quantity }));
  };

  // Match cart items with product details
  const cartDetails = cartItems.map(item => {
    const product = products.find(p => p.id === item.productId);
    return product ? { ...item, product } : null;
  }).filter(Boolean); // Remove null items

  // Calculate total cost of items in cart
  // const subtotal = cartDetails.reduce((acc, item) => acc + item.product.price * item.quantity, 0);

  /**
   * Format price with Indian currency format
   * @param {number} price - The price to format
   * @returns {string} Formatted price string
   */
  const formatPrice = (price) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      minimumFractionDigits: 2,
    }).format(price);
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen bg-gray-50">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-500"></div>
      </div>
    );
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 20 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ duration: 0.6, ease: "easeInOut" }} 
      className="bg-gray-50 min-h-screen"
    >
      <div className="container mx-auto px-4 py-12">
        {/* Cart Header */}
        <div className="text-center mb-10">
          <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-4">Your Shopping Cart</h1>
          <p className="text-gray-600 max-w-xl mx-auto">
            Review and manage the items in your cart before proceeding to checkout
          </p>
        </div>
        
        {cartItems.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-lg p-8 text-center max-w-lg mx-auto">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-6">
              <ShoppingBag className="text-gray-500" size={28} />
            </div>
            <h2 className="text-2xl font-bold text-gray-800 mb-4">Your cart is empty</h2>
            <p className="text-gray-600 mb-8">
              Looks like you haven't added any items to your cart yet.
            </p>
            <Link 
              to="/products"
              className="inline-flex items-center justify-center bg-blue-600 text-white px-6 py-3 rounded-lg shadow-md hover:bg-blue-700 transition duration-200"
            >
              Continue Shopping
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Cart Items - Left Column */}
            <div className="lg:col-span-3">
              <div className="bg-white rounded-2xl shadow-lg overflow-hidden mb-6">
                <div className="p-6 border-b border-gray-100">
                  <h2 className="text-xl font-semibold text-gray-800">Cart Items ({cartDetails.length})</h2>
                </div>
                
                <div className="divide-y divide-gray-100">
                  {cartDetails.map(item => (
                    <div key={item.productId} className="p-6 flex flex-col md:flex-row items-center">
                      {/* Product Image */}
                      <div className="w-24 h-24 flex-shrink-0 bg-gray-50 rounded-lg overflow-hidden border border-gray-200">
                        <img 
                          src={item.product.image} 
                          alt={item.product.name} 
                          className="w-full h-full object-contain"
                        />
                      </div>
                      
                      {/* Product Info */}
                      <div className="md:ml-6 flex-grow mt-4 md:mt-0 text-center md:text-left">
                        <h3 className="text-lg font-medium text-gray-900">{item.product.name}</h3>
                        <p className="text-sm text-gray-500 mt-1">{item.product.type}</p>
                        <p className="text-blue-600 font-semibold mt-2">{formatPrice(item.product.price)}</p>
                      </div>
                      
                      {/* Quantity Controls */}
                      <div className="flex items-center mt-4 md:mt-0">
                        <div className="flex items-center border border-gray-300 rounded-lg overflow-hidden">
                          <button 
                            onClick={() => handleQuantityChange(item.productId, Math.max(1, item.quantity - 1))}
                            className="p-2 bg-gray-50 hover:bg-gray-100 transition-colors text-gray-700"
                            aria-label="Decrease quantity"
                          >
                            <Minus size={16} />
                          </button>
                          <input 
                            type="number" 
                            value={item.quantity}
                            onChange={(e) => handleQuantityChange(item.productId, parseInt(e.target.value) || 1)}
                            className="w-12 p-1 text-center border-x border-gray-300 focus:outline-none text-black bg-white"
                            min="1"
                          />
                          <button 
                            onClick={() => handleQuantityChange(item.productId, item.quantity + 1)}
                            className="p-2 bg-gray-50 hover:bg-gray-100 transition-colors text-gray-700"
                            aria-label="Increase quantity"
                          >
                            <Plus size={16} />
                          </button>
                        </div>
                        
                        {/* Remove Button */}
                        <button 
                          onClick={() => handleRemove(item.productId)} 
                          className="ml-4 p-2 text-red-600 hover:text-red-700 hover:bg-red-50 rounded-full transition-colors"
                          aria-label="Remove item"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row justify-center gap-4 mt-6">
                <Link 
                  to="/checkout" 
                  className="bg-blue-600 text-white text-center py-3 px-6 rounded-lg shadow hover:bg-blue-700 transition duration-200 font-medium"
                >
                  <div className="flex items-center justify-center">
                    <span>Checkout</span>
                    <ChevronRight size={18} className="ml-2" />
                  </div>
                </Link>
                
                <Link 
                  to="/products" 
                  className="border border-gray-300 bg-white text-gray-700 text-center py-3 px-6 rounded-lg hover:bg-gray-50 transition duration-200"
                >
                  Continue Shopping
                </Link>
              </div>
            </div>
          </div>
        )}
        
        {/* Popular Products Recommendation */}
        <div className="mt-16">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">You might also like</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {popularProducts.slice(0, 4).map(product => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </div>
    </m.div>
  );
}

export default Cart;
