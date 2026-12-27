import withPWAInit from "next-pwa";

const withPWA = withPWAInit({
  dest: "public",
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === "development",
  runtimeCaching: [
    {
      // Exercise demo GIFs / images — cache hard, they never change
      urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|svg|gif|webp)$/i,
      handler: "CacheFirst",
      options: {
        cacheName: "media",
        expiration: { maxEntries: 500, maxAgeSeconds: 60 * 60 * 24 * 90 },
      },
    },
    {
      urlPattern: /^https:\/\/wger\.de\/api\/.*/i,
      handler: "StaleWhileRevalidate",
      options: { cacheName: "wger-api" },
    },
    {
      urlPattern: /^https:\/\/world\.openfoodfacts\.org\/.*/i,
      handler: "StaleWhileRevalidate",
      options: { cacheName: "off-api" },
    },
    {
      // App shell
      urlPattern: ({ request }) => request.mode === "navigate",
      handler: "NetworkFirst",
      options: { cacheName: "pages", networkTimeoutSeconds: 3 },
    },
    {
      urlPattern: /\.(?:js|css|woff2?)$/i,
      handler: "StaleWhileRevalidate",
      options: { cacheName: "static" },
    },
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.wger.de" },
      { protocol: "https", hostname: "**.exercisedb.io" },
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "images.openfoodfacts.org" },
    ],
  },
};

export default withPWA(nextConfig);
