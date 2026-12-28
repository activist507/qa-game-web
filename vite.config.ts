import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Puts the site's own address where search engines and link previews need a full URL. */
function siteFiles(site: string): Plugin {
  return {
    name: 'site-files',
    transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', site),
    generateBundle() {
      const robots = ['User-agent: *', 'Disallow: /admin', ...(site ? ['', `Sitemap: ${site}/sitemap.xml`] : [])];
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots.join('\n') + '\n' });
      if (!site) return;
      const urls = ['/', '/about', '/contact'].map((p) => `  <url><loc>${site}${p}</loc></url>`).join('\n');
      this.emitFile({
        type: 'asset',
        fileName: 'sitemap.xml',
        source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Where the Laravel API is running. Override with VITE_API_TARGET (e.g. the mock API).
  const target = env.VITE_API_TARGET || 'http://localhost:8000';
  // Vercel provides the production domain at build time; VITE_SITE_URL overrides it.
  const site = (env.VITE_SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, '');

  return {
    plugins: [react(), tailwindcss(), siteFiles(site)],
    define: { __SITE_URL__: JSON.stringify(site) },
    server: {
      port: 5173,
      proxy: { '/api': { target, changeOrigin: true } },
    },
  };
});
