import { defineConfig } from "vite"

// Story 0013: independent Claude Desktop mod artifact. Bundles the adapter with the single
// classifier source into one readable ES module; static plugin files come from packaging/.
export default defineConfig({
  publicDir: "packaging/claude-desktop",
  build: {
    outDir: "dist/claude-desktop",
    emptyOutDir: true,
    copyPublicDir: true,
    target: "es2022",
    minify: false,
    sourcemap: false,
    lib: {
      entry: "src/adapters/claude-desktop/register.ts",
      formats: ["es"],
      fileName: () => "reasoning-router/hooks/register.js",
    },
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
})
