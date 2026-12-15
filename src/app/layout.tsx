import "@fontsource-variable/heebo"
import "./style.css"
export const metadata = { title: "מצפן | שגרת הקורס", description: "לוח זמנים ומשימות לקורס", appleWebApp: { capable: true } }
export const viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#123d40" }
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl">
      <body>{children}</body>
    </html>
  )
}
