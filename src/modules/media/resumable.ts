// Google Drive resumable upload protocol, also emulated by the local demo store.
// https://developers.google.com/workspace/drive/api/guides/manage-uploads#resumable
export type Reply = { status: number; range: string | null }
export type Transport = (url: string, headers: Record<string, string>, body: Blob | null, progress: (sent: number) => void) => Promise<Reply>
/** Chunks must be multiples of 256 KiB, except the last one. */
export const CHUNK = 32 * 256 * 1024
export class UploadError extends Error {
  constructor(
    public code: "expired" | "network" | "rejected",
    message = "ההעלאה נכשלה",
  ) {
    super(message)
  }
}
/** Bytes the server already holds, read from a 308 "Range: bytes=0-N" header. */
export function received(reply: Reply) {
  const end = reply.range?.match(/^bytes=0-(\d+)$/)?.[1]
  return end === undefined ? 0 : Number(end) + 1
}
const done = (status: number) => status === 200 || status === 201
/** Asks the server how much of an interrupted upload arrived. Returns the size when already complete. */
export async function status(url: string, size: number, send: Transport) {
  const reply = await send(url, { "Content-Range": "bytes */" + size }, null, () => undefined)
  if (done(reply.status)) return size
  if (reply.status === 308) return received(reply)
  throw new UploadError(reply.status === 404 || reply.status === 410 ? "expired" : "rejected")
}
/** Sends the file from a given offset in chunks, continuing after each acknowledged chunk. */
export async function upload(url: string, file: Blob, send: Transport, progress: (fraction: number) => void, from = 0, chunk = CHUNK) {
  let offset = from
  progress(offset / file.size)
  while (offset < file.size) {
    const end = Math.min(offset + chunk, file.size) - 1
    const reply = await send(url, { "Content-Range": `bytes ${offset}-${end}/${file.size}` }, file.slice(offset, end + 1), (sent) =>
      progress((offset + sent) / file.size),
    )
    if (done(reply.status)) return progress(1)
    if (reply.status !== 308) throw new UploadError(reply.status === 404 || reply.status === 410 ? "expired" : "rejected")
    const next = received(reply)
    // A server may keep less than was sent. Never move backwards past what it confirmed.
    if (next <= offset) throw new UploadError("network", "השרת לא אישר את קבלת הנתונים")
    offset = next
    progress(offset / file.size)
  }
  // Every byte was acknowledged but no completion arrived. Ask once more.
  if ((await status(url, file.size, send)) !== file.size) throw new UploadError("network")
  progress(1)
}
