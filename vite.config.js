import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // secrets/ and .dev.vars hold access codes: never serve them (the rest of deny is Vite's default).
  server: { port: 5180, strictPort: true, fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", ".dev.vars", "**/secrets/**"] } },
  // probe/ holds data experiments: keep it out of the app's scan and tests.
  optimizeDeps: { entries: ["index.html"] },
  test: { include: ["src/**/*.test.js", "proxy/**/*.test.js"] },
});
