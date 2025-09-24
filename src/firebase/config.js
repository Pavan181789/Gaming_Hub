import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { initializeFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDP9sRaJaKlRlPaMtlnf35oNEmubonxlLs",
  authDomain: "mouse-website.firebaseapp.com",
  projectId: "mouse-website",
  storageBucket: "mouse-website.firebasestorage.app",
  messagingSenderId: "817267935366",
  appId: "1:817267935366:web:b0debfba1677ae12e8a907",
  measurementId: "G-7E5YRTWX9T"
};

// Read ReadMe.MD on GitHub to setup this project properly
// https://github.com/itfeelsharsh/shop/blob/main/README.md

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Firestore with experimentalForceLongPolling to fix WebChannel connection issues
// This helps prevent 400 Bad Request errors that occur when writing to Firestore
export const db = initializeFirestore(app, {
    experimentalAutoDetectLongPolling: true,
    useFetchStreams: false
});
