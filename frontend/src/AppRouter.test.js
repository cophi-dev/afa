import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import App from './App';
import ClaimPage from './ClaimPage';
import LandingPage from './landing/LandingPage';
import ProgressPage from './components/ProgressPage';
import { hasEditorDeepLink } from './utils/editorDeepLink';

jest.mock('./App', () => function MockEditor() {
  return <div data-testid="editor-app">Editor</div>;
});

jest.mock('./landing/LandingPage', () => function MockLanding() {
  return <div data-testid="landing-page">Landing</div>;
});

jest.mock('./ClaimPage', () => function MockClaim() {
  return <div data-testid="claim-page">Claim</div>;
});

jest.mock('./components/ProgressPage', () => function MockProgress() {
  return <div data-testid="progress-page">Progress</div>;
});

function LocationDisplay() {
  const location = useLocation();
  return (
    <div data-testid="location">
      {location.pathname}
      {location.search}
    </div>
  );
}

function HomeRoute() {
  const location = useLocation();
  if (hasEditorDeepLink(location.search)) {
    return <Navigate to={`/editor${location.search}`} replace />;
  }
  return <LandingPage />;
}

function TestRouter({ initialEntries }) {
  return (
    <MemoryRouter initialEntries={initialEntries}>
      <LocationDisplay />
      <Routes>
        <Route path="/" element={<HomeRoute />} />
        <Route path="/editor" element={<App />} />
        <Route path="/claim" element={<ClaimPage />} />
        <Route path="/progress" element={<ProgressPage />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('App routing', () => {
  it('renders Landing on / without editor params', () => {
    render(<TestRouter initialEntries={['/']} />);
    expect(screen.getByTestId('landing-page')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('redirects /?tokenId=9502 to /editor preserving query', () => {
    render(<TestRouter initialEntries={['/?tokenId=9502&utm_source=test']} />);
    expect(screen.getByTestId('location')).toHaveTextContent('/editor?tokenId=9502&utm_source=test');
    expect(screen.getByTestId('editor-app')).toBeInTheDocument();
  });

  it('renders Editor on /editor', () => {
    render(<TestRouter initialEntries={['/editor']} />);
    expect(screen.getByTestId('editor-app')).toBeInTheDocument();
  });

  it('renders ClaimPage on /claim', () => {
    render(<TestRouter initialEntries={['/claim']} />);
    expect(screen.getByTestId('claim-page')).toBeInTheDocument();
  });

  it('renders ProgressPage on /progress', () => {
    render(<TestRouter initialEntries={['/progress']} />);
    expect(screen.getByTestId('progress-page')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/progress');
  });
});