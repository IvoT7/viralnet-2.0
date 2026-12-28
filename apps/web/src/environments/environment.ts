/**
 * Production build (the website on Render). The API runs on Render (free plan, see render.yaml) with its
 * database on Neon. Set apiUrl to '' to hide every feature that needs the server.
 */
export const environment = {
  production: true,
  apiUrl: 'https://viralnet-api.onrender.com/api',
};
