const ALLOWED_REMOTE_HOSTS = [
  "images.unsplash.com",
  "firebasestorage.googleapis.com",
  "storage.googleapis.com",
  "lh3.googleusercontent.com",
];

/**
 * Validates whether an image URL is a safe local asset, inline image data URL, or allowed remote HTTPS host.
 */
export function isValidImageSource(src: string): boolean {
  const clean = src.trim();
  if (clean.startsWith("/images/") || clean.startsWith("data:image/")) return true;
  try {
    const parsed = new URL(clean);
    return parsed.protocol === "https:" && ALLOWED_REMOTE_HOSTS.includes(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Resizes and compresses a local image file into a WebP/JPEG data URL within a target byte budget.
 */
export function resizeImageToDataUrl(file: File, targetMaxBytes = 160_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new window.Image();
      img.onload = () => {
        const steps = [
          { maxWidth: 1600, quality: 0.88 },
          { maxWidth: 1400, quality: 0.84 },
          { maxWidth: 1200, quality: 0.8 },
          { maxWidth: 1000, quality: 0.74 },
          { maxWidth: 850, quality: 0.68 },
          { maxWidth: 720, quality: 0.6 },
          { maxWidth: 600, quality: 0.54 },
        ];
        const probe = document.createElement("canvas");
        probe.width = 1;
        probe.height = 1;
        const mimeType = probe.toDataURL("image/webp", 0.9).startsWith("data:image/webp")
          ? "image/webp"
          : "image/jpeg";
        let output = "";
        for (const step of steps) {
          const scale = img.width > step.maxWidth ? step.maxWidth / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(String(reader.result));
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          output = canvas.toDataURL(mimeType, step.quality);
          if (output.length <= targetMaxBytes) {
            break;
          }
        }
        resolve(output || String(reader.result));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
