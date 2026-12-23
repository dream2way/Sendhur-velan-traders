import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseServices } from "@/lib/firebase/config";

let storageUnavailableForSession = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_ENABLED === "false";

export async function uploadProductImageToStorage(
  file: File,
  productKey: string,
): Promise<string | null> {
  if (storageUnavailableForSession) return null;
  const services = getFirebaseServices();
  if (!services) return null;

  services.storage.maxUploadRetryTime = 25000;
  services.storage.maxOperationRetryTime = 25000;

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
  const storageRef = ref(services.storage, `products/${productKey}/${Date.now()}-${safeName}`);

  try {
    const snapshot = await Promise.race([
      uploadBytes(storageRef, file, {
        contentType: file.type || "image/jpeg",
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
