/**
 * Production build (Netlify). The API is not hosted yet (Phase 1, step 5), so apiUrl is
 * empty and the features that need the server (save to server, My scenarios) stay hidden.
 * When the server is hosted, put its URL here, e.g. 'https://viralnet-api.onrender.com/api'.
 */
export const environment = {
  production: true,
  apiUrl: '',
};
