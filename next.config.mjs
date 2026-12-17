/** @type {import('next').NextConfig} */
const nextConfig = {
  // PGlite (local database) and the Postgres driver run only on the server.
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "fit-file-parser"],
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
