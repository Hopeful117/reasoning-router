import { gui } from "@opencode/plugin/gui/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [
    gui({
      entry: "src/adapters/opencode/gui-experimental.ts",
      outFile: "dist/gui-experimental.cjs",
    }),
  ],
})
