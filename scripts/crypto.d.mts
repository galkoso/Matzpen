export function hash(code: string): string
export function seal(code?: string): { hash: string; cipher: string }
export function reveal(cipher: string): string
