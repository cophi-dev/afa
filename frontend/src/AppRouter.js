import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import App from './App';
import ClaimPage from './ClaimPage';
import LandingPage from './LandingPage';
import { hasEditorDeepLink } from './utils/editorDeepLink';

function HomeRoute() {
  const location = useLocation();
  if (hasEditorDeepLink(location.search)) {
    return <Navigate to={`/editor${location.search}`} replace />;
  }
  return <LandingPage />;
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/editor" element={<App />} />
        <Route path="/claim" element={<ClaimPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}