import { MAX_PHOTO_BYTES } from "../../shared/catalog";

export async function preparePhoto(file: File) {
  if (!["image/jpeg", "image/png"].includes(file.type)) throw new Error("Pilih foto JPG atau PNG.");
  if (file.size > 10_000_000) throw new Error("Pilih foto dengan ukuran maksimal 10 MB.");
  const picture = await createImageBitmap(file).catch(() => {
    throw new Error("Foto tidak dapat dibaca. Pilih berkas JPG atau PNG lain.");
  });
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 960 / Math.max(picture.width, picture.height));
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Foto belum dapat diproses.");
    context.fillStyle = "#f2f6fe";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const url = canvas.toDataURL("image/jpeg", 0.84);
    if (url.length > MAX_PHOTO_BYTES * 4 / 3) throw new Error("Coba unggah foto dengan resolusi lebih kecil.");
    return url;
  } finally {
    picture.close();
  }
}
