// Media storage providers. Business logic depends only on MediaStore so Drive can be swapped or mocked.
export type Upload = { url: string; method: "PUT"; headers: Record<string, string> }
export type Remote = { id: string; size: number; mime: string }
export type Quota = { used: number; limit: number | null }
export interface MediaStore {
  /** Prepare a direct browser upload so large files never pass through serverless functions. */
  begin(file: { id: string; name: string; mime: string; size: number; folder: string[] }): Promise<Upload>
  /** Find the uploaded object by the upload id the server assigned, never by a client-supplied identifier. */
  confirm(id: string): Promise<Remote | null>
  read(remote: string, range?: string | null): Promise<Response>
  remove(remote: string): Promise<void>
  quota(): Promise<Quota>
}
export class StoreError extends Error {
  constructor(public code: "reauth" | "temporary" | "missing") {
    super(code)
  }
}
export const LIMITS = { image: 26214400, video: 2147483648 }
export const TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "video/mp4", "video/quicktime", "video/webm"] as const
const ascii = (b: Uint8Array, from: number, to: number) => String.fromCharCode(...b.slice(from, to))
/** Checks leading bytes so a renamed file can't pose as an image or video. */
export function signature(mime: string, b: Uint8Array) {
  if (mime === "image/jpeg") return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
  if (mime === "image/png") return ascii(b, 1, 4) === "PNG" && b[0] === 0x89
  if (mime === "image/webp") return ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP"
  if (mime === "video/webm") return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3
  // HEIC, HEIF, MP4 and QuickTime are ISO base media files with a leading box type.
  return ["ftyp", "moov", "wide", "mdat", "free", "skip"].includes(ascii(b, 4, 8))
}
