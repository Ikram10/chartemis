/** Above this a screenshot is made smaller before it is uploaded: the free plan holds 1 GB (readiness plan 2.2). */
export const SHRINK_ABOVE = 1_000_000;
/** A 4K screen's width: nothing wider is kept. */
const WIDEST = 3840;

/** Quality first, so prices stay sharp at full size; the picture itself only shrinks when that isn't enough. */
const TRIES: readonly { readonly quality: number; readonly width: number }[] = [
  { quality: 0.9, width: WIDEST },
  { quality: 0.8, width: WIDEST },
  { quality: 0.8, width: 2880 },
  { quality: 0.8, width: 2560 },
  { quality: 0.7, width: 2560 },
  { quality: 0.7, width: 1920 },
];

/** The size to draw at: never larger than the picture is. */
export function fitWidth(size: { readonly width: number; readonly height: number }, width: number): { width: number; height: number } {
  const scale = Math.min(1, width / size.width);
  return { width: Math.round(size.width * scale), height: Math.max(1, Math.round(size.height * scale)) };
}

/** A smaller JPG of a large screenshot; the file itself when it is small already, can't be read, or wouldn't get smaller. */
export async function shrinkScreenshot(file: File): Promise<File> {
  if (file.size <= SHRINK_ABOVE) return file;
  let picture: ImageBitmap | null = null;
  try {
    picture = await createImageBitmap(file);
    let best: Blob = file;
    for (const { quality, width } of TRIES) {
      const size = fitWidth(picture, width);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const draw = canvas.getContext("2d");
      if (!draw) break;
      // A JPG has no transparency: what was see-through becomes white, not black.
      draw.globalCompositeOperation = "copy";
      draw.imageSmoothingQuality = "high";
      draw.drawImage(picture, 0, 0, size.width, size.height);
      draw.globalCompositeOperation = "destination-over";
      draw.fillStyle = "white";
      draw.fillRect(0, 0, size.width, size.height);
      const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (made && made.type === "image/jpeg" && made.size < best.size) best = made;
      if (best.size <= SHRINK_ABOVE) break;
    }
    return best === file ? file : new File([best], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  } finally {
    picture?.close();
  }
}
