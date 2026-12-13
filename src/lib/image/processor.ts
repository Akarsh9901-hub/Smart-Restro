import sharp from "sharp";

export type SupportedImageMimeType =
  | "image/jpeg"
  | "image/png"
  | "image/webp";

export interface PreprocessedImage {
  buffer: Buffer;
  mimeType: SupportedImageMimeType;
  width: number;
  height: number;
}

export interface ImagePreprocessOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  outputFormat?: "jpeg" | "png" | "webp";
}

const DEFAULT_OPTIONS: Required<ImagePreprocessOptions> = {
  maxWidth: 2048,
  maxHeight: 2048,
  quality: 88,
  outputFormat: "jpeg",
};

/**
 * Preprocesses menu photographs or scanned menu pages using Sharp
 * to normalize orientation, dimensions, and contrast before AI vision extraction.
 */
export async function preprocessMenuImage(
  inputBuffer: Buffer,
  options: ImagePreprocessOptions = {}
): Promise<PreprocessedImage> {
  if (typeof window !== "undefined") {
    throw new Error("preprocessMenuImage() must only be called on the server");
  }

  const opts = { ...DEFAULT_OPTIONS, ...options };

  let pipeline = sharp(inputBuffer)
    .rotate()
    .resize({
      width: opts.maxWidth,
      height: opts.maxHeight,
      fit: "inside",
      withoutEnlargement: true,
    })
    .normalize();

  let mimeType: SupportedImageMimeType = "image/jpeg";

  if (opts.outputFormat === "png") {
    pipeline = pipeline.png({ compressionLevel: 8 });
    mimeType = "image/png";
  } else if (opts.outputFormat === "webp") {
    pipeline = pipeline.webp({ quality: opts.quality });
    mimeType = "image/webp";
  } else {
    pipeline = pipeline.jpeg({ quality: opts.quality, mozjpeg: true });
    mimeType = "image/jpeg";
  }

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });

  return {
    buffer: data,
    mimeType,
    width: info.width,
    height: info.height,
  };
}
