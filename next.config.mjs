/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          { key: 'Permissions-Policy', value: 'microphone=(self "https://*.daily.co"), camera=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.daily.co blob: https://*.clarity.ms https://c.bing.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
              "connect-src 'self' https://*.vapi.ai wss://*.vapi.ai https://*.daily.co wss://*.daily.co https://res.cloudinary.com https://*.sentry.io https://*.clarity.ms https://c.bing.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
              "img-src 'self' data: https://res.cloudinary.com https://images.unsplash.com https://*.clarity.ms https://c.bing.com https://*.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com",
              "frame-src https://www.google.com https://*.daily.co",
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              "media-src 'self' https://*.daily.co https://res.cloudinary.com",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
