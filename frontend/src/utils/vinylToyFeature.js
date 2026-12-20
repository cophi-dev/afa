/**
 * Client UI for Stage 1 3D Vinyl Toy (button, 2D/3D toggle, status).
 * Server route /api/vinyl-toy stays deployed; set REACT_APP_ENABLE_VINYL_TOY=true to show UI.
 */
export const VINYL_TOY_UI_ENABLED = process.env.REACT_APP_ENABLE_VINYL_TOY === 'true';