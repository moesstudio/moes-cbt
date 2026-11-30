export async function compressImageToWebp(
  input: File | Blob | string,
  maxDim = 1000,
  quality = 0.78
): Promise<Blob> {
  const src =
    typeof input === "string"
      ? input
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
          reader.readAsDataURL(input);
        });

  return new Promise<Blob>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas tidak tersedia untuk kompresi gambar."));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob);
          } else {
            reject(new Error("Gagal mengonversi gambar ke WebP."));
          }
        },
        "image/webp",
        quality
      );
    };
    img.onerror = () => reject(new Error("File gambar tidak valid."));
    img.src = src;
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal mengonversi blob ke Data URL."));
    reader.readAsDataURL(blob);
  });
}
