import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Renderer bundle (Vite, matching the shipped bundle's glob and asset pipeline).
// `base: "./"` is required because Electron loads index.html from the filesystem
// (`loadFile`) rather than from an HTTP origin.
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: false,
    sourcemap: false,
    target: "chrome156",
  },
});
