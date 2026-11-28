import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const backendUrl = env.VITE_API_URL || "http://localhost:3000";

  const apiProxy: ProxyOptions = {
    target: backendUrl,
    changeOrigin: true,
    headers: { origin: backendUrl },
  };

  return {
    plugins: [react()],
    appType: "spa",
    server: {
      proxy: {
        "/api": apiProxy,
        "/docs": apiProxy,
        "/swagger-ui": apiProxy,
      },
    },
  };
});
