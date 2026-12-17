/**
 * Static export for GitHub Pages. The API is a separate Supabase Edge Function (see lib/api, scripts/build-api.mjs).
 * NEXT_PUBLIC_BASE_PATH is "/form" on GitHub Pages (https://<user>.github.io/form/) and empty locally.
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
};

export default nextConfig;