import next from "eslint-config-next/core-web-vitals"
const config = [...next, { ignores: ["supabase/**", "src/types/**", "test-results/**", "tests/load.js", ".next/**"] }]

export default config
