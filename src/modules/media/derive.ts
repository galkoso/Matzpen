// Browser-only. Makes small JPEG derivatives on the uploader's device so the server needs no image processing.
type Source = { el: CanvasImageSource; width: number; height: number }
const LIMIT = 2 * 1024 * 1024
function jpeg(src: Source, max: number, quality: number) {
  const scale = Math.min(1, max / Math.max(src.width, src.height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(src.width * scale))
  canvas.height = Math.max(1, Math.round(src.height * scale))
  canvas.getContext("2d")!.drawImage(src.el, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality))
}
async function fit(src: Source, max: number) {
  for (const q of [0.82, 0.7, 0.55]) {
    const blob = await jpeg(src, max, q)
    if (blob && blob.size <= LIMIT) return blob
  }
  return null
}
function frame(file: File) {
  return new Promise<Source | null>((resolve) => {
    const video = document.createElement("video"),
      url = URL.createObjectURL(file)
    const finish = (v: Source | null) => {
      clearTimeout(timer)
      resolve(v)
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    const timer = setTimeout(() => finish(null), 10000)
    video.muted = true
    video.playsInline = true
    video.preload = "auto"
    video.onloadeddata = () => (video.currentTime = Math.min(1, (video.duration || 0) / 10))
    video.onseeked = () => finish(video.videoWidth ? { el: video, width: video.videoWidth, height: video.videoHeight } : null)
    video.onerror = () => finish(null)
    video.src = url
  })
}
/** A 640 px thumbnail for every file, plus a 2048 px JPEG preview for HEIC/HEIF. Returns nulls if the browser cannot decode the file. */
export async function derivatives(file: File) {
  try {
    if (file.type.startsWith("video/")) {
      const src = await frame(file)
      return { thumb: src && (await fit(src, 640)), preview: null }
    }
    const bitmap = await createImageBitmap(file)
    const src = { el: bitmap, width: bitmap.width, height: bitmap.height }
    const heif = file.type === "image/heic" || file.type === "image/heif"
    const result = { thumb: await fit(src, 640), preview: heif ? await fit(src, 2048) : null }
    bitmap.close()
    return result
  } catch {
    return { thumb: null, preview: null }
  }
}
