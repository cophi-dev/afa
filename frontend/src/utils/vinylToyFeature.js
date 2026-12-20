/**
 * Cinema CGI render UI (Stage 1). Server route `/api/vinyl-toy` stays for compatibility.
 * Live on production by default; set REACT_APP_ENABLE_VINYL_TOY=false to hide the UI.
 */
export const VINYL_TOY_UI_ENABLED = process.env.REACT_APP_ENABLE_VINYL_TOY !== 'false';