import { TRPCError } from "@trpc/server";

// Fits within the existing 50 MB JSON body limit after base64 encoding.
export const MAX_RECORDING_BYTES = 32 * 1024 * 1024;
export const MAX_RECORDING_BASE64_LENGTH = Math.ceil(MAX_RECORDING_BYTES / 3) * 4;
export const MAX_RECORDING_DURATION_SECONDS = 24 * 60 * 60;

const recordingFormats: Record<string, { mediaType: "audio" | "video"; extension: string }> = {
  "audio/webm": { mediaType: "audio", extension: "webm" },
  "audio/mp4": { mediaType: "audio", extension: "m4a" },
  "audio/m4a": { mediaType: "audio", extension: "m4a" },
  "audio/x-m4a": { mediaType: "audio", extension: "m4a" },
  "audio/mpeg": { mediaType: "audio", extension: "mp3" },
  "audio/mp3": { mediaType: "audio", extension: "mp3" },
  "audio/wav": { mediaType: "audio", extension: "wav" },
  "audio/wave": { mediaType: "audio", extension: "wav" },
  "audio/x-wav": { mediaType: "audio", extension: "wav" },
  "audio/ogg": { mediaType: "audio", extension: "ogg" },
  "audio/aac": { mediaType: "audio", extension: "aac" },
  "video/webm": { mediaType: "video", extension: "webm" },
  "video/mp4": { mediaType: "video", extension: "mp4" },
  "video/ogg": { mediaType: "video", extension: "ogv" },
  "video/quicktime": { mediaType: "video", extension: "mov" },
};

export function decodeRecording(input: { mediaData: string; mediaType: "audio" | "video"; contentType: string }) {
  const contentType = input.contentType.split(";", 1)[0].trim().toLowerCase();
  const format = recordingFormats[contentType];
  if (!format || format.mediaType !== input.mediaType) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Unsupported recording content type or media type mismatch" });
  }
  const encoded = input.mediaData;
  if (!encoded.length || encoded.length > MAX_RECORDING_BASE64_LENGTH) {
    throw new TRPCError({ code: "BAD_REQUEST", message: `Recording must contain media and be no larger than ${MAX_RECORDING_BYTES / (1024 * 1024)} MB` });
  }
  // Buffer.from silently ignores invalid characters, padding and truncated data.
  if (encoded.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(encoded) || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Recording contains malformed base64 data" });
  }
  const buffer = Buffer.from(encoded, "base64");
  if (!buffer.length || buffer.length > MAX_RECORDING_BYTES || buffer.toString("base64") !== encoded) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Recording contains empty, malformed or oversized media data" });
  }
  return { buffer, contentType, extension: format.extension };
}

const stopWords = new Set((
  "a an and are as at be been being but by can could did do does for from had has have he her here hers him his how i if in into is it its just like me more most my of on once or our ours out really remember said she so some than that the their them then there these they this those through to too us very was we were what when where which while who why will with would you your yours about after again all also am any because before both each even get got much not now only other over same such tell time up used way well went story recording memory"
).split(" "));

/** Local, deterministic fallback; never presented as AI-generated. */
export function fallbackKeywords(text: string, limit = 8): string[] {
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(new RegExp("[\\p{L}\\p{N}]+(?:['’-][\\p{L}\\p{N}]+)*", "gu")) ?? [];
  for (const word of words) {
    if (word.length < 3 || stopWords.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  // Stable sort retains first appearance for equal frequency.
  return Array.from(counts).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([word]) => word);
}

export function parseKeywords(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(new Set(value.filter((word): word is string => typeof word === "string")
    .map(word => word.trim().slice(0, 100)).filter(Boolean))).slice(0, 8);
}
