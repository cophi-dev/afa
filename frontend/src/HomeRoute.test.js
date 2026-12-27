import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import HomeRoute from './HomeRoute';

jest.mock('./landing/LandingPage', () => function MockLanding() {
  return <div data-testid="landing">landing</div>;
});

jest.mock('react-router-dom', () => {
  const actual = jest.requireActual('react-router-dom');
  return {
    ...actual,
    Navigate: ({ to }) => <div data-testid="redirect">{to}</div>,
  };
});

test('renders landing when no tokenId', () => {
  render(
    <MemoryRouter initialEntries={['/']}>
      <HomeRoute />
    </MemoryRouter>,
  );
  expect(screen.getByTestId('landing')).toBeInTheDocument();
});

test('redirects tokenId deep links to /editor', () => {
  render(
    <MemoryRouter initialEntries={['/?tokenId=42&assetType=AFA']}>
      <HomeRoute />
    </MemoryRouter>,
  );
  expect(screen.getByTestId('redirect').textContent).toBe('/editor?tokenId=42&assetType=AFA');
});