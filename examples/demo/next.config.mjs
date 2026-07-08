/** @type {import('next').NextConfig} */
export default {
  // These packages ship raw TypeScript source, so Next must transpile them.
  // (The widget is prebuilt to dist, so it isn't listed here.)
  transpilePackages: ["@voice-assistant/server", "@voice-assistant/shared"],
};
