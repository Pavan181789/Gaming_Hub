// Mice.jsx
import React from 'react';
import { Navigate } from 'react-router-dom';

// Simple wrapper that redirects to Products filtered for Mice
export default function Mice() {
  return <Navigate to="/products?type=Mice" replace />;
}
