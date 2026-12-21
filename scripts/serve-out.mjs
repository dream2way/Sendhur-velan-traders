import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const OUT_DIR = path.resolve("out");
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".xml": "application/xml; charset=utf-8",
};

function resolveFile(urlPath) {
  let cleanPath = "/";
  try {
    cleanPath = decodeURIComponent(urlPath.split("?")[0] || "/");
  } catch {
    return { filePath: path.join(OUT_DIR, "404.html"), status: 400 };
  }
  const normalized = cleanPath === "/" ? "/index.html" : cleanPath.replace(/\/+$/, "");

  const candidates = [
    path.join(OUT_DIR, normalized),
    path.join(OUT_DIR, `${normalized}.html`),
    path.join(OUT_DIR, normalized, "index.html"),
  ];

  for (const candidate of candidates) {
    if (!candidate.startsWith(OUT_DIR)) continue;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return { filePath: candidate, status: 200 };
    }
  }

  if (cleanPath.startsWith("/products/")) {
    const rewrite = path.join(OUT_DIR, "products", "natural-latex-mattress.html");
    if (fs.existsSync(rewrite)) {
      return { filePath: rewrite, status: 200 };
    }
  }

  const notFound = path.join(OUT_DIR, "404.html");
  return { filePath: notFound, status: 404 };
}

const server = http.createServer((req, res) => {
  const { filePath, status } = resolveFile(req.url || "/");
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(status, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Serving out/ at http://127.0.0.1:${PORT}`);
});
