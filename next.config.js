/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  // keep native / heavy server packages out of the webpack bundle
  serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node', 'sharp'],
  webpack: (config, { isServer, webpack }) => {
    if (!isServer) {
      // pptxgenjs/exceljs reference Node built-ins (node:fs, node:https) behind runtime checks;
      // strip the `node:` scheme and stub them out for the browser bundle.
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:/, (resource) => {
          resource.request = resource.request.replace(/^node:/, '');
        }),
      );
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false, https: false, http: false, path: false, os: false, zlib: false, stream: false, crypto: false,
      };
    }
    // @imgly/background-removal ships .mjs files with import.meta / ES module syntax
    // that Terser can't process — tell webpack to treat them as ES modules directly.
    config.module.rules.push({
      test: /\.mjs$/,
      include: /node_modules/,
      type: 'javascript/auto',
    });
    return config;
  },
};

module.exports = nextConfig;
