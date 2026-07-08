import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  external: ["react", "react-dom"],
  // Bundle the workspace-internal contract into the published artifact.
  noExternal: ["@voice-assistant/shared"],
  // ponytail: esbuild strips directive prologues, so re-add the RSC client
  // boundary to the emitted files — the host imports this as a client component.
  banner: { js: '"use client";' },
});
