import path from "node:path";
import type { NextConfig } from "next";

// Inline scripts and styles stay allowed: Next writes its page data as inline
// scripts and MUI injects styles. What the policy buys is that no script,
// frame or connection can come from anywhere but here and Nhost.
// 'wasm-unsafe-eval' is for pdfme's PDF worker; 'unsafe-eval' only for dev.
const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' data: blob: https://*.nhost.run",
    "worker-src 'self' blob:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
].join('; ');

const securityHeaders = [
    { key: 'Content-Security-Policy', value: csp },
    {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
    },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
    },
];

// NEXT_OUTPUT=standalone builds the self-contained Node server for the
// container (apps/web/Dockerfile). The Cloudflare build leaves it unset.
const standalone = process.env.NEXT_OUTPUT === 'standalone';

const nextConfig: NextConfig = {
    experimental: {},
    ...(standalone ? { output: 'standalone', outputFileTracingRoot: path.join(__dirname, '../..') } : {}),
    transpilePackages: ["@attester/shared"],
    webpack(config, { isServer, webpack }) {
        // pdfme 6's PDF engine imports node: modules behind Node-only branches.
        if (!isServer) config.plugins.push(new webpack.IgnorePlugin({ resourceRegExp: /^node:/ }));
        return config;
    },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
            // The query on a verify page is the certificate. Same-origin
            // requests would otherwise carry it in the Referer header.
            { source: '/verify', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
            { source: '/org/:slug/verify', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
        ];
    },
};

export default nextConfig;
