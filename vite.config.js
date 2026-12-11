import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import phoneCheckHandler from "./api/phone/check.js";

async function toWebRequest(request) {
  const headers = new Headers(request.headers);
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  return new Request(new URL(request.url, `http://${request.headers.host}`), {
    method: request.method,
    headers,
    body
  });
}

function localPhoneApi() {
  return {
    name: "local-phone-api",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url, "http://localhost").pathname;
        if (path !== "/api/phone/check") return next();

        try {
          const webRequest = await toWebRequest(request);
          let statusCode = 200;
          const webResponse = {
            status(code) {
              statusCode = code;
              return this;
            },
            json(payload) {
              response.statusCode = statusCode;
              response.setHeader("content-type", "application/json");
              response.end(JSON.stringify(payload));
            },
            end() {
              response.statusCode = statusCode;
              response.end();
            }
          };
          await phoneCheckHandler(webRequest, webResponse);
        } catch (error) {
          next(error);
        }
      });
    }
  };
}

// When the real jspdf package is not installed (offline PC without a full
// node_modules copy), Vite aliases "jspdf" to the built-in offline fallback
// so the whole app still works and PDFs open as a printable preview.
const jspdfInstalled = existsSync(
  fileURLToPath(new URL("./node_modules/jspdf/package.json", import.meta.url))
);

export default defineConfig(({ mode }) => {
  const serverEnv = loadEnv(mode, process.cwd(), "");
  for (const key of [
    "FIREBASE_ADMIN_SERVICE_ACCOUNT_JSON",
    "FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_PROJECT_ID",
    "APP_ORIGIN"
  ]) {
    if (serverEnv[key]) process.env[key] = serverEnv[key];
  }

  return {
    plugins: [react(), localPhoneApi()],
    server: { port: 5173, host: true },
    build: { outDir: "dist" },
    resolve: {
      alias: jspdfInstalled
        ? undefined
        : { jspdf: fileURLToPath(new URL("./src/utils/pdf/jspdf-fallback.js", import.meta.url)) }
    }
  };
});