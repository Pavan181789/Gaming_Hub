import React, { Fragment, useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Transition } from '@headlessui/react';
import {
  HomeIcon,
  TagIcon,
  UserCircleIcon,
  ShoppingBagIcon
} from '@heroicons/react/24/outline';
import { Keyboard, Mouse, Square } from 'lucide-react';
import { useAuthState } from 'react-firebase-hooks/auth';
import { auth, db } from '../firebase/config';
import { signOut } from 'firebase/auth';
import { toast } from 'react-toastify';
import { getDoc, doc } from 'firebase/firestore';
import { useSelector } from 'react-redux';
import logger from '../utils/logger';

/**
 * Utility function to combine CSS classes conditionally
 * @param  {...string} classes - CSS class names to combine
 * @returns {string} - Combined class names
 */
function classNames(...classes) {
  return classes.filter(Boolean).join(' ');
}

export default function Navbar() {
  // Centralized palette tokens for easy tweaking
  const palette = {
    // Replace with your exact brand HEX if desired
    bg: 'bg-[#0b0b0b]',
    bgMuted: 'bg-[#0a0a0a]',
    border: 'border-[#1f1f1f]',
    text: 'text-[#c9c9c9]',
    textMuted: 'text-[#a3a3a3]',
    textStrong: 'text-[#ffffff]',
    accentPurple: 'bg-[#8B5CF6]',
    accentPurpleText: 'text-[#B39DFF]',
    accentGreen: 'text-[#44D62C]',
    accentGreenBg: 'bg-[#44D62C]',
    hoverBg: 'hover:bg-white/5',
  };
  const [user] = useAuthState(auth);
  const [profilePic, setProfilePic] = useState('');
  const [userName, setUserName] = useState('User');
  const [profileLoading, setProfileLoading] = useState(false);
  const location = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  
  // Get cart items from Redux store
  const cartItems = useSelector(state => state.cart.items);
  
  // Use useMemo to avoid recalculating on every render
  const cartItemCount = useMemo(() => {
    return cartItems.reduce((total, item) => total + item.quantity, 0);
  }, [cartItems]);

  // Define navigation items for both top navbar and bottom tab bar
  const mainNavItems = [
    { name: 'Home', href: '/', icon: HomeIcon, exact: true },
    { name: 'Products', href: '/products', icon: TagIcon },
    { name: 'Keyboards', href: '/products?type=Keyboards', icon: TagIcon, type: 'Keyboards' },
    { name: 'Mouses', href: '/products?type=Mice', icon: TagIcon, type: 'Mice' },
    { name: 'MousePads', href: '/products?type=MousePads', icon: TagIcon, type: 'MousePads' },
  ];

  // Determine active state for top tabs, including query param based categories
  const isTopItemActive = (item) => {
    if (item.name === 'Home') {
      return location.pathname === '/';
    }
    if (item.name === 'Products' && location.pathname.startsWith('/products') && !item.type) {
      // When on /products without a specific type filter tab
      const params = new URLSearchParams(location.search || '');
      return !params.get('type');
    }
    if (item.type && location.pathname.startsWith('/products')) {
      const params = new URLSearchParams(location.search || '');
      const t = (params.get('type') || '').toString().trim().toLowerCase();
      return t === item.type.toLowerCase();
    }
    return false;
  };

  // Define items for the bottom tab navigation, including essentials like Cart and Account
  const bottomNavItems = [
    { name: 'Home', href: '/', icon: HomeIcon, exact: true },
    { name: 'Products', href: '/products', icon: TagIcon },
    { name: 'Cart', href: '/cart', icon: ShoppingBagIcon, count: cartItemCount },
    { name: 'Account', href: '/signin', icon: UserCircleIcon },
  ];

  /**
   * Fetches user profile data from Firestore
   * Uses caching mechanism to avoid redundant fetches
   * Has proper error handling to prevent app crashes
   */
  const fetchProfileData = useCallback(async () => {
    // Skip if user not authenticated or if already loading
    if (!user || profileLoading) return;
    
    // Use cached profile data from sessionStorage if available
    const cachedProfile = sessionStorage.getItem(`profile_${user.uid}`);
    if (cachedProfile) {
      try {
        const profileData = JSON.parse(cachedProfile);
        setProfilePic(profileData.profilePic || 'https://via.placeholder.com/40');
        setUserName(profileData.name || 'User');
        return;
      } catch (error) {
        // If parse fails, proceed with fetch
        logger.error("Failed to parse cached profile", error, "Navbar");
      }
    }
    
    try {
      setProfileLoading(true);
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        // Cache the profile data
        sessionStorage.setItem(`profile_${user.uid}`, JSON.stringify({
          profilePic: userData.profilePic || 'https://via.placeholder.com/40',
          name: userData.name || 'User'
        }));
        
        setProfilePic(userData.profilePic || 'https://via.placeholder.com/40');
        setUserName(userData.name || 'User');
      }
    } catch (error) {
      logger.error("Failed to fetch profile data", error, "Navbar");
      // Use default values on error
      setProfilePic('https://via.placeholder.com/40');
      setUserName('User');
    } finally {
      setProfileLoading(false);
    }
  }, [user, profileLoading]);

  useEffect(() => {
    if (user) {
      fetchProfileData();
    }
  }, [user, fetchProfileData]);

  useEffect(() => {
    let ticking = false;

    const updateScrollDir = () => {
      const scrollY = window.scrollY;
      setIsScrolled(scrollY > 20);
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateScrollDir);
        ticking = true;
      }
    };

    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  /**
   * Handle user sign out with proper error handling and logging
   */
  const handleSignOut = async () => {
    try {
      logger.user.action("Sign out");
      await signOut(auth);
      toast.success("Successfully signed out!");
    } catch (error) {
      logger.error("Sign out failed", error, "Auth");
      toast.error("Error signing out: " + (error.message || "Please try again."));
    }
  };

  return (
    <>
      {/* Top Navigation Bar (for desktop and tablet) */}
      <nav
        className={`
          fixed top-0 left-0 right-0 z-50
          transition-all duration-300
          hidden md:block {/* Hidden on mobile, block on md and larger */}
          ${isScrolled 
            ? 'bg-neutral-900/95 border-b border-neutral-800 shadow-black/10 shadow-sm' 
            : 'bg-neutral-900/80 border-b border-transparent'}
        `}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex-shrink-0">
              <Link to="/" className="flex items-center space-x-2">
                <img
                  className="h-8 w-auto"
                  src="https://cdn-icons-png.freepik.com/512/5260/5260498.png"
                  alt="PixelCrafts"
                />
                <span className="font-semibold text-lg text-white">PixelCrafts</span>
              </Link>
            </div>

            {/* Desktop Navigation Links */}
            <div className="hidden md:flex items-center space-x-2">
              {mainNavItems.map((item) => (
                <div
                  key={item.name}
                  className="relative"
                >
                  <Link
                    to={item.href}
                    className={classNames(
                      isTopItemActive(item)
                        ? 'text-accent-300'
                        : 'text-gray-300 hover:text-white',
                      'flex items-center px-3 py-2 text-sm font-medium rounded-md transition-all duration-200 hover:bg-neutral-800/40'
                    )}
                  >
                    <item.icon className="h-5 w-5 mr-1.5" />
                    {item.name}
                  </Link>
                  {isTopItemActive(item) && (
                    <div className="pointer-events-none absolute -bottom-1 left-3 right-3 h-0.5 bg-purple-500" />
                  )}
                </div>
              ))}
            </div>

            <div className="flex items-center space-x-6">
              <div className="relative">
                <Link
                  to="/cart"
                  className="text-gray-300 hover:text-white transition-colors"
                >
                  <ShoppingBagIcon className="h-6 w-6" />
                  {cartItemCount > 0 && (
                    <div className="absolute -top-2 -right-2 bg-accent-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
                      {cartItemCount}
                    </div>
                  )}
                </Link>
              </div>
              
              {user ? (
                <div className="relative h-9">
                  <Menu as="div" className="relative inline-block text-left">
                    <div>
                      <div>
                        <Menu.Button className="flex items-center space-x-2 rounded-full focus:outline-none focus:ring-2 focus:ring-accent-500 focus:ring-offset-2 focus:ring-offset-neutral-900">
                          <img
                            className="h-9 w-9 rounded-full object-cover ring-2 ring-white"
                            src={profilePic}
                            alt={userName}
                          />
                          <span className="text-sm font-medium text-gray-200">{userName}</span>
                        </Menu.Button>
                      </div>
                    </div>

                    <Transition
                      as={Fragment}
                      enter="transition ease-out duration-200"
                      enterFrom="transform opacity-0 scale-95"
                      enterTo="transform opacity-100 scale-100"
                      leave="transition ease-in duration-75"
                      leaveFrom="transform opacity-100 scale-100"
                      leaveTo="transform opacity-0 scale-95"
                    >
                      <Menu.Items className="absolute right-0 mt-2 w-48 origin-top-right rounded-xl bg-neutral-900 py-1 shadow-lg ring-1 ring-neutral-800 focus:outline-none z-50">
                        
                        <Menu.Item>
                          {({ active }) => (
                            <button
                              onClick={handleSignOut}
                              className={classNames(
                                active ? 'bg-neutral-800' : '',
                                'flex w-full items-center px-4 py-2 text-sm text-gray-200'
                              )}
                            >
                              <svg className="mr-3 h-5 w-5 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                              </svg>
                              Sign out
                            </button>
                          )}
                        </Menu.Item>
                      </Menu.Items>
                    </Transition>
                  </Menu>
                </div>
              ) : (
                <div className="flex items-center space-x-4">
                  <div>
                    <Link
                      to="/signin"
                      className="text-gray-300 hover:text-white px-4 py-2 text-sm font-medium rounded-md transition-colors"
                    >
                      Sign in
                    </Link>
                  </div>
                  <div>
                    <Link
                      to="/signup"
                      className="bg-accent-500 text-white px-4 py-2 text-sm font-medium rounded-md hover:bg-accent-600 transition-colors shadow-md hover:shadow-lg"
                    >
                      Sign up
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Neon green accent line under main nav (desktop) */}
      <div
        className={`hidden md:block h-[2px] ${palette.accentGreenBg}`}
        style={{ boxShadow: '0 0 8px 1px #44D62C' }}
      ></div>

      {/* Spacer for the fixed top navbar (only for desktop/tablet) */}
      <div className="hidden md:block h-16"></div>

      {/* Secondary Category Strip (desktop only) */}
      <div className={`hidden md:block ${palette.bgMuted} border-b ${palette.border} sticky top-16 z-40`}> {/* sticky under 64px navbar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-center space-x-8 h-12">
            {[
              { name: 'Keyboards', type: 'Keyboards', href: '/products?type=Keyboards', icon: Keyboard },
              { name: 'Mouses',   type: 'Mice',      href: '/products?type=Mice', icon: Mouse },
              { name: 'MousePads', type: 'MousePads', href: '/products?type=MousePads', icon: Square },
            ].map((cat) => {
              const active = isTopItemActive({ name: cat.name, type: cat.type });
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.name}
                  to={cat.href}
                  title={cat.name}
                  className={classNames(
                    active ? palette.accentGreen : `${palette.text} hover:${palette.textStrong}`,
                    'relative flex items-center gap-2 text-sm font-medium px-3 py-1 rounded-md transition-colors'
                  )}
                >
                  <Icon size={18} />
                  <span>{cat.name}</span>
                  {active && (
                    <span className="absolute mt-7 h-[2px] w-12 bg-green-500 rounded-full" />
                  )}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile category strip (horizontal scroll) */}
      <div className={`md:hidden ${palette.bg} border-b ${palette.border} sticky top-0 z-40`}> {/* stick to top on mobile */}
        {/* Mobile announcement removed as per request */}
        <div className="px-3 py-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center space-x-3">
            {[
              { name: 'Keyboards', type: 'Keyboards', href: '/products?type=Keyboards', icon: Keyboard },
              { name: 'Mouses',   type: 'Mice',      href: '/products?type=Mice', icon: Mouse },
              { name: 'MousePads', type: 'MousePads', href: '/products?type=MousePads', icon: Square },
            ].map((cat) => {
              const active = isTopItemActive({ name: cat.name, type: cat.type });
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.name}
                  to={cat.href}
                  title={cat.name}
                  className={classNames(
                    active ? 'bg-green-600/20 text-green-400 ring-1 ring-green-600' : `${palette.text} ring-1 ${palette.border}`,
                    'flex items-center gap-2 whitespace-nowrap px-3 py-1.5 rounded-full text-sm'
                  )}
                >
                  <Icon size={16} />
                  <span>{cat.name}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Tab Navigation (for mobile) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-neutral-900 border-t border-neutral-800 shadow-lg z-50">
        <div className="max-w-md mx-auto flex justify-around items-center h-16 px-2">
          {bottomNavItems.map((item) => (
            <Link
              key={item.name}
              to={item.href}
              className={classNames(
                ((item.exact && location.pathname === item.href) || (!item.exact && location.pathname.startsWith(item.href) && item.href !== '/') || (item.href === '/' && location.pathname === '/'))
                  ? 'text-accent-400 scale-110' // Active state: accent text and slightly larger icon/text
                  : 'text-gray-400 hover:text-white',
                'flex flex-col items-center justify-center flex-1 pt-1 pb-1 text-xs font-medium transition-all duration-150 ease-in-out focus:outline-none'
              )}
              onClick={() => {
                // Optional: close any open modals or perform other actions on tab click
                // setIsMobileMenuOpen(false); // If we had a modal menu this would be useful
              }}
            >
              <div className="relative">
                {/* Show profile picture instead of icon for Account tab when user is logged in */}
                {item.name === 'Account' && user ? (
                  <img
                    src={profilePic}
                    alt={userName}
                    className="h-6 w-6 mb-0.5 rounded-full object-cover ring-1 ring-neutral-700"
                  />
                ) : (
                  <item.icon className="h-6 w-6 mb-0.5" />
                )}
                {item.name === 'Cart' && item.count > 0 && (
                  <span className="absolute -top-1 -right-2.5 bg-accent-500 text-white text-[10px] font-semibold w-4 h-4 rounded-full flex items-center justify-center ring-1 ring-neutral-900">
                    {item.count > 9 ? '9+' : item.count}
                  </span>
                )}
              </div>
              <span className="truncate">{item.name}</span>
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
