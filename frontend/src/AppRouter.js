import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import App from './App';
import ClaimPage from './ClaimPage';
import HomeRoute from './HomeRoute';

const ProgressPage = lazy(() => import('./components/ProgressPage'));

function ProgressRouteFallback() {
  return (
    <div className="progress-route-fallback" role="status" aria-live="polite">
      Loading mint progress…
    </div>
  );
}

export default function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/editor" element={<App />} />
        <Route path="/claim" element={<ClaimPage />} />
        <Route
          path="/progress"
          element={(
            <Suspense fallback={<ProgressRouteFallback />}>
              <ProgressPage />
            </Suspense>
          )}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}