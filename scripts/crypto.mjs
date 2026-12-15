import { randomBytes, createCipheriv, createDecipheriv, createHmac } from "node:crypto"
function key() {
  return Buffer.from(process.env.INVITE_KEY, "hex")
}
export function hash(code) {
  return createHmac("sha256", key()).update(code.trim().toUpperCase()).digest("hex")
}
export function seal(code = randomBytes(12).toString("hex").toUpperCase()) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(), iv)
  const ciphertext = Buffer.concat([c.update(code), c.final()])
  return { hash: hash(code), cipher: Buffer.concat([iv, c.getAuthTag(), ciphertext]).toString("base64") }
}
export function reveal(cipher) {
  const raw = Buffer.from(cipher, "base64"),
    d = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12))
  d.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString()
}
