import Link from "next/link"
import { Compass } from "lucide-react"
/** Shared frame for the public privacy and terms pages. Google reviews these during OAuth verification. */
export function Legal({ title, he, en }: { title: string; he: React.ReactNode; en: React.ReactNode }) {
  const contact = process.env.CONTACT_EMAIL
  return (
    <main className="legal wrap stack">
      <Link href="/" className="brand row">
        <Compass size={30} /> מצפן
      </Link>
      <h1>{title}</h1>
      <section className="stack">{he}</section>
      <p>יצירת קשר: {contact ? <a href={"mailto:" + contact}>{contact}</a> : "מנהל המערכת של הקורס"}</p>
      <hr />
      <section className="stack" dir="ltr" lang="en">
        {en}
        <p>Contact: {contact ? <a href={"mailto:" + contact}>{contact}</a> : "the course system administrator"}</p>
      </section>
      <footer className="row wrapline">
        <Link href="/privacy">מדיניות פרטיות · Privacy</Link>
        <Link href="/terms">תנאי שימוש · Terms</Link>
      </footer>
    </main>
  )
}
