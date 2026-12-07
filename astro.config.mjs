// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

/**
 * The public URL of the deployed site. Used for absolute links in the RSS
 * and iCal feeds. Set SITE_URL in your host's environment settings; Vercel
 * and Cloudflare Pages provide a fallback automatically.
 */
function resolveSiteUrl() {
  if (process.env.SITE_URL) return process.env.SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  if (process.env.CF_PAGES_URL) return process.env.CF_PAGES_URL;
  return 'http://localhost:4321';
}

// https://astro.build/config
export default defineConfig({
  site: resolveSiteUrl(),
  output: 'static',
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
  },
});
