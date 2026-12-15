import { connection } from "next/server"
import { Legal } from "@/components/legal"
export const metadata = { title: "מצפן | תנאי שימוש" }
export default async function Terms() {
  await connection()
  return (
    <Legal
      title="תנאי שימוש"
      he={
        <>
          <p>מצפן מיועדת למשתתפי הקורס ולצוות שקיבלו קוד הזמנה. החשבון אישי ואין להעביר אותו או את קוד ההזמנה לאחרים.</p>
          <ul>
            <li>מעלים לגלריה רק תמונות וסרטונים שאושרו לצילום ולשיתוף, ושיש לכם זכות לשתף.</li>
            <li>אין להעלות תוכן פוגעני, מסווג או תוכן שמפר זכויות של אחרים. מנהל המערכת רשאי לדחות או להסיר תוכן.</li>
            <li>לוחות הזמנים והתזכורות מוצגים לנוחות. המקור המחייב הוא הודעות צוות הקורס.</li>
            <li>הגישה עשויה להיחסם לאחר סיום הקורס או בעת הפרת התנאים.</li>
          </ul>
        </>
      }
      en={
        <>
          <h2>Terms of Use (English summary)</h2>
          <ul>
            <li>Matzpen is for invited course participants and staff. Accounts and invitation codes are personal.</li>
            <li>Upload only media you are authorized to share and that was approved for photography. The administrator may reject or remove content.</li>
            <li>Schedules and reminders are provided for convenience. Official course communications prevail.</li>
            <li>Access may end after the course or if these terms are violated.</li>
          </ul>
        </>
      }
    />
  )
}
