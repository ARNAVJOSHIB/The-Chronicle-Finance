/** @type {import('next').NextConfig} */
const nextConfig = {
  // Build validation enabled - fixes ESLint warnings and TS errors during build
  // Previously had ignoreBuildErrors: true which masked 78 lint problems and stale TS cache
};

export default nextConfig;
