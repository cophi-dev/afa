import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import LandingPage from './landing/LandingPage';
import { hasEditorDeepLink } from './utils/editorDeepLink';

/**
 * `/` serves the gallery landing; editor deep links redirect to `/editor`.
 */
export default function HomeRoute() {
  const location = useLocation();
  if (hasEditorDeepLink(location.search)) {
    return <Navigate to={`/editor${location.search}`} replace />;
  }
  return <LandingPage />;
}