import { defineConfig } from "vite";
import { resolve } from "node:path";
import { copyFile, mkdir } from "node:fs/promises";

export default defineConfig({
  root: "public",
  publicDir: false,
  plugins: [{
    name: "copy-logo-source-for-svg",
    apply: "build",
    async closeBundle() {
      await mkdir(resolve("dist/assets"), { recursive: true });
      await copyFile(resolve("public/assets/logo-original.png"), resolve("dist/assets/logo-original.png"));
      await copyFile(resolve("public/robots.txt"), resolve("dist/robots.txt"));
    },
  }],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      input: { store: resolve("public/index.html"), admin: resolve("public/admin.html") },
      output: { manualChunks: {
        "firebase-auth": ["firebase/auth"],
        "firebase-firestore": ["firebase/firestore"],
        "firebase-app": ["firebase/app"],
      } },
    },
  },
});
