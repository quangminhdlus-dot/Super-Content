import {readFileSync} from "node:fs";
import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";

const {revision} = JSON.parse(readFileSync(new URL("./public/prompter/release.json", import.meta.url), "utf8"));
export default defineConfig({
  base: "./",
  // React chỉ áp cho giao diện mới trong ui/; giao diện cũ (src/) giữ nguyên.
  plugins: [react({include: /\/ui\/.*\.tsx?$/})],
  define: {__PROMPTER_REVISION__: JSON.stringify(revision)},
  build: {
    rollupOptions: {
      input: {
        main: new URL("./index.html", import.meta.url).pathname,
        moi: new URL("./moi/index.html", import.meta.url).pathname,
      },
    },
  },
});
