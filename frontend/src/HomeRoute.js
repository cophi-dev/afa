import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import LandingPage from './landing/LandingPage';

/**
 * `/` serves the gallery landing; deep links with tokenId redirect to the editor.
 */
export default function HomeRoute() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  if (params.get('tokenId')) {
    return <Navigate to={`/editor${location.search}`} replace />;
  }
  return <LandingPage />;
}