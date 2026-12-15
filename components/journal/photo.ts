"use client";

import { asBuffer, base64UrlToBytes, bytesToBase64Url } from "@/lib/crypto/bytes";
import { decryptFile, encryptFile, exportKeyBytes, generateFileKey } from "@/lib/crypto/keys";
import type { JournalPhoto } from "@/lib/schema/journal";

// Re-encode a small image on the device, dropping the original filename and location metadata.
export async function preparePhoto(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) throw Error();
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  } finally {
    image.close();
  }
  for (const quality of [0.82, 0.62, 0.42]) {
    const preview = canvas.toDataURL("image/jpeg", quality);
    if (preview.length > 339900) continue;
    const bytes = Uint8Array.from(atob(preview.split(",")[1]), (c) => c.charCodeAt(0));
    const fileKey = await generateFileKey();
    const { ciphertext, iv } = await encryptFile(bytes, fileKey);
    const data = bytesToBase64Url(iv) + bytesToBase64Url(ciphertext);
    return { preview, photo: { data, key: bytesToBase64Url(await exportKeyBytes(fileKey)) } };
  }
  throw Error();
}

export async function openPhoto({ data, key }: JournalPhoto) {
  const fileKey = await crypto.subtle.importKey("raw", asBuffer(base64UrlToBytes(key)), "AES-GCM", false, ["decrypt"]);
  const bytes = await decryptFile(base64UrlToBytes(data.slice(16)), base64UrlToBytes(data.slice(0, 16)), fileKey);
  return "data:image/jpeg;base64," + bytesToBase64Url(bytes).replaceAll("-", "+").replaceAll("_", "/");
}
