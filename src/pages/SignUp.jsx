// SignUp.jsx
import React, { useState } from 'react';
import { auth, db } from '../firebase/config';
import {
  signInWithPopup,
  signInWithRedirect,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import { useNavigate, useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useDispatch } from 'react-redux';
import { setUser } from '../redux/userSlice';
import { m } from "framer-motion";

function SignUp() {
  const [socialLoading, setSocialLoading] = useState({ google: false });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  // reCAPTCHA removed for simpler auth flow
  
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useDispatch();
  
  // Get the redirect path from location state if exists
  const from = location.state?.from?.pathname || "/";
  
  // reCAPTCHA removed

  const handleSocialSignUp = async (e, providerType) => {
    // Prevent the default form submission
    e.preventDefault();
    e.stopPropagation();
    
    // Set the appropriate loading state
    setSocialLoading(prev => ({
      ...prev,
      [providerType]: true
    }));

    // Create provider based on type
    const provider = new GoogleAuthProvider();
    // Encourage account selection dialog
    if (providerType === 'google' && provider.setCustomParameters) {
      provider.setCustomParameters({ prompt: 'select_account' });
    }

    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        email: user.email,
        name: user.displayName || '',
        profilePic: user.photoURL || '',
        cart: [],
      }, { merge: true });

      dispatch(setUser(user));
      toast.success("Sign up successful!");
      // Redirect to intended destination or home
      navigate(from, { replace: true });
    } catch (error) {
      console.error("Error with social sign up:", error);
      const code = error?.code || 'unknown';
      // If popup was blocked or closed, retry with redirect flow
      if (code === 'auth/popup-closed-by-user' || code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request') {
        try {
          toast.info("Popup was blocked/closed. Redirecting to provider...");
          await signInWithRedirect(auth, provider);
          return; // control will continue after redirect
        } catch (redirectErr) {
          console.error("Redirect sign-up failed:", redirectErr);
          toast.error(redirectErr.message || "Redirect sign-up failed.");
        }
      } else {
        toast.error(error.message || "An error occurred.");
      }
    } finally {
      // Reset loading state
      setSocialLoading(prev => ({
        ...prev,
        [providerType]: false
      }));
    }
  };

  const handleEmailSignUp = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const user = result.user;
      if (name.trim()) {
        await updateProfile(user, { displayName: name.trim() });
      }
      await setDoc(doc(db, 'users', user.uid), {
        uid: user.uid,
        email: user.email,
        name: name.trim() || user.displayName || '',
        profilePic: user.photoURL || '',
        cart: [],
      }, { merge: true });
      dispatch(setUser(user));
      toast.success('Sign up successful!');
      navigate(from, { replace: true });
    } catch (error) {
      console.error('Email sign up error:', error);
      toast.error(error.message || 'Failed to sign up');
    }
  };
  
  // reCAPTCHA removed

  return (
    <m.div
      initial={{ opacity: 0, y: 50 }} 
      animate={{ opacity: 1, y: 0 }} 
      transition={{ duration: 0.6, ease: "easeInOut" }} 
      className="container mx-auto px-4 py-8 bg-gray-50"
    >
      <div className="flex justify-center items-center min-h-screen bg-gray-50 pt-20">
        <div
          className="w-full max-w-md bg-white p-8 rounded-lg shadow-md"
        >
          <h2 className="text-3xl font-semibold text-center mb-6">Sign Up</h2>
          
          {/* reCAPTCHA removed */}
          
          {/* Email/password sign-up */}
          <form onSubmit={handleEmailSignUp} className="space-y-3">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Full Name"
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 characters)"
              className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
              minLength={6}
            />
            <button
              type="submit"
              className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition duration-200"
              
            >
              Create account
            </button>
          </form>

          <div className="mt-4">
            <button 
              type="button"
              onClick={(e) => handleSocialSignUp(e, 'google')}
              className="w-full bg-red-500 text-white py-2 rounded-lg mb-2 hover:bg-red-600 transition duration-200"
              disabled={socialLoading.google}
            >
              {socialLoading.google ? "Processing..." : "Sign up with Google"}
            </button>
          </div>
          <p className="mt-4 text-center text-gray-600">
            Already have an account? <a href="/signin" className="text-blue-600 hover:underline">Sign In</a>
          </p>
        </div>
      </div>
    </m.div>
  );
}

export default SignUp;