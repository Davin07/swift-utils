import type { APIRoute } from 'astro';
import { TOOLS } from '../data/tools';

const SITE = 'https://swiftutils.app';

export const GET: APIRoute = () => {
  const paths = ['/', '/image/', '/about/', ...TOOLS.map((tool) => tool.href)];
  const urls = paths
    .map((path) => `  <url><loc>${new URL(path, SITE).href}</loc></url>`)
    .join('\n');

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
