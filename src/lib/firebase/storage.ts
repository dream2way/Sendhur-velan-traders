import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseServices } from "@/lib/firebase/config";

const MAX_UPLOAD_DIMENSION = 1400;
const WEBP_QUALITY = 0.84;
const IMMUTABLE_CACHE_CONTROL = "public, max-age=31536000, immutable";

let storageUnavailableForSession = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED === "false";

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

async function decodeImageDimensions(file: File): Promise<{
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, targetW: number, targetH: number) => void;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, targetW, targetH) => ctx.drawImage(bitmap, 0, 0, targetW, targetH),
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("image-decode-failed"));
      element.src = objectUrl;
    });
    return {
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      draw: (ctx, targetW, targetH) => ctx.drawImage(img, 0, 0, targetW, targetH),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

/**
 * Resizes oversized raster uploads to <=1400px and converts them to WebP for fast storefront loads.
 */
async function optimizeImageForUpload(file: File): Promise<{
  blob: Blob;
  contentType: string;
  extension: string | null;
}> {
  const originalType = file.type || "image/jpeg";
  if (
    typeof document === "undefined" ||
    !originalType.startsWith("image/") ||
    originalType === "image/svg+xml" ||
    originalType === "image/gif"
  ) {
    return { blob: file, contentType: originalType, extension: null };
  }

  let decoded: Awaited<ReturnType<typeof decodeImageDimensions>> | null = null;
  try {
    decoded = await decodeImageDimensions(file);
    const maxSide = Math.max(decoded.width, decoded.height);
    if (!maxSide) {
      return { blob: file, contentType: originalType, extension: null };
    }
    const scale = maxSide > MAX_UPLOAD_DIMENSION ? MAX_UPLOAD_DIMENSION / maxSide : 1;
    const targetW = Math.max(1, Math.round(decoded.width * scale));
    const targetH = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return { blob: file, contentType: originalType, extension: null };
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    decoded.draw(ctx, targetW, targetH);

    const webpBlob = await canvasToBlob(canvas, "image/webp", WEBP_QUALITY);
    if (webpBlob && webpBlob.type === "image/webp") {
      if (originalType === "image/webp" && scale === 1 && webpBlob.size >= file.size) {
        return { blob: file, contentType: originalType, extension: null };
      }
      return { blob: webpBlob, contentType: "image/webp", extension: "webp" };
    }
    return { blob: file, contentType: originalType, extension: null };
  } catch {
    return { blob: file, contentType: originalType, extension: null };
  } finally {
    decoded?.cleanup();
  }
}

export async function uploadProductImageToStorage(
  file: File,
  productKey: string,
): Promise<string | null> {
  if (storageUnavailableForSession) return null;
  const services = getFirebaseServices();
  if (!services) return null;

  services.storage.maxUploadRetryTime = 25000;
  services.storage.maxOperationRetryTime = 25000;

  const prepared = await optimizeImageForUpload(file);
  const rawSafeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const baseName = prepared.extension
    ? `${rawSafeName.replace(/\.[^.]+$/, "") || "image"}.${prepared.extension}`
    : rawSafeName;
  const storageRef = ref(services.storage, `products/${productKey}/${Date.now()}-${baseName}`);

  try {
    const snapshot = await Promise.race([
      uploadBytes(storageRef, prepared.blob, {
        contentType: prepared.contentType,
        cacheControl: IMMUTABLE_CACHE_CONTROL,
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("storage-upload-timeout")), 30000),
      ),
    ]);
    return await getDownloadURL(snapshot.ref);
  } catch (err) {
    const code = (err as { code?: string })?.code ?? "";
    const message = err instanceof Error ? err.message : "";
    console.warn("Firebase Storage upload failed:", code || message, err);
    if (
      code.includes("bucket-not-found") ||
      code.includes("project-not-found") ||
      code.includes("no-default-bucket")
    ) {
      storageUnavailableForSession = true;
    }
    return null;
  }
}

export async function uploadHomeBannerImageToStorage(file: File): Promise<string | null> {
  return uploadProductImageToStorage(file, "home-banners");
}
