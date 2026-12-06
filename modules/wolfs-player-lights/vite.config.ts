import { cpSync, mkdirSync } from "node:fs";
import { defineConfig } from "vite";

const MODULE_ID = "wolfs-player-lights";

function copyStatic() {
  mkdirSync("dist", { recursive: true });
  cpSync("static", "dist", { recursive: true });
}

function foundryStaticPlugin() {
  return {
    name: "foundry-static",
    buildStart() {
      copyStatic();
    },
    writeBundle() {
      copyStatic();
    },
  };
}

export default defineConfig({
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: "src/module.ts",
      formats: ["es"],
      fileName: () => `${MODULE_ID}.mjs`,
    },
    rollupOptions: {
      output: {
        assetFileNames: "[name][extname]",
      },
    },
    target: "es2022",
    minify: false,
  },
  plugins: [foundryStaticPlugin()],
});
