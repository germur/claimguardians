// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

import sitemap from '@astrojs/sitemap';
import { editorialGuides, guideHref } from './src/data/editorial-guides';
import { estimateComparisonPath } from './src/lib/estimate-comparison';

// Actual content revisions, not build dates. Update only when the page changes materially.
const revisedCities = ['miami', 'fort-lauderdale', 'west-palm-beach', 'boca-raton', 'orlando', 'kissimmee', 'daytona-beach', 'lakeland', 'tampa', 'fort-myers', 'cape-coral', 'naples', 'jacksonville', 'los-angeles', 'san-francisco', 'san-diego', 'sacramento'];
const restoredPaths = new Set(['/', '/company/', '/contact/', '/free-claim-review/', '/service-areas/', '/services/', '/terms-of-service/', '/resources/claim-review-guide/', '/es/guia-reclamacion/', '/services/water-damage/', '/services/fire-damage/', '/services/roof-damage/', '/services/mold-claims/', '/services/hurricane-damage/', '/services/denied-claims/', ...['los-angeles', 'sacramento', 'san-diego', 'san-francisco'].map(city => `/service-areas/${city}/`)]);
const revisedPaths = new Set(['/', '/privacy-policy/', '/company/', '/service-areas/north-carolina/', '/resources/', '/services/denied-claims/', '/services/mold-claims/', '/services/roof-damage/', '/services/hurricane-damage/', ...['charlotte', 'raleigh', 'wilmington', 'asheville', 'fayetteville', 'jacksonville-nc'].map(city => `/service-areas/north-carolina/${city}/`), '/services/fire-damage/', '/services/water-damage/', ...revisedCities.map(city => `/service-areas/${city}/`)]);

const strategyPaths = new Set([
  '/', '/services/', '/resources/', '/resources/claim-review-guide/', '/service-areas/', '/service-areas/florida/', '/service-areas/california/',
  ...revisedCities.map(city => `/service-areas/${city}/`),
  ...['charlotte', 'raleigh', 'wilmington', 'asheville', 'fayetteville', 'jacksonville-nc', 'denied-insurance-claim-nc'].map(slug => `/service-areas/north-carolina/${slug}/`),
  ...['water-damage', 'fire-damage', 'roof-damage', 'mold-claims', 'hurricane-damage', 'denied-claims'].map(service => `/services/${service}/`),
  ...editorialGuides.map(guide => guideHref(guide.slug)),
]);

const estimateRevisionPaths = new Set([estimateComparisonPath, '/resources/', '/services/denied-claims/', '/resources/supplemental-homeowners-insurance-claim/', '/resources/recoverable-depreciation/']);
const claimGuideRevisionPaths = new Set([
  '/resources/how-to-file-a-homeowners-insurance-claim/',
  '/resources/water-damage-insurance-claim/',
  '/resources/how-to-file-a-flood-insurance-claim/',
]);

// https://astro.build/config
export default defineConfig({
  site: 'https://allclaimguardians.com',
  trailingSlash: 'always',
  integrations: [
    react(),
    sitemap({
      filter: (page) => !page.endsWith('/free-claim-review/thank-you/'),
      // Asegura que el sitemap liste las URLs canónicas CON barra final
      serialize(item) {
        if (!item.url.endsWith('/')) item.url += '/';
        const path = new URL(item.url).pathname;
        item.lastmod = claimGuideRevisionPaths.has(path) ? '2026-12-07' : estimateRevisionPaths.has(path) ? '2026-12-03' : strategyPaths.has(path) ? '2026-11-25' : restoredPaths.has(path) ? '2026-11-19' : revisedPaths.has(path) ? '2026-11-18' : '2026-10-19';
        return item;
      },
    }),
  ],

  vite: {
    plugins: [tailwindcss()]
  }
});
