import { mediaManifest } from "./media-build";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { clinicDataPath } from "./src/clinics/select";

export default defineConfig({
  define: { __MEDIA__: JSON.stringify(mediaManifest()) },
  plugins: [tailwindcss(), tanstackStart({ server: { entry: "server" } }), nitro(), react()],
  resolve: {
    alias: {
      "@clinic-data": clinicDataPath(),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
    dedupe: ["react", "react-dom", "@tanstack/react-router"],
  },
});
