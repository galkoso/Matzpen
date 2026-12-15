import { connection } from "next/server"
import { Legal } from "@/components/legal"
export const metadata = { title: "מצפן | מדיניות פרטיות" }
export default async function Privacy() {
  await connection()
  return (
    <Legal
      title="מדיניות פרטיות"
      he={
        <>
          <p>מצפן היא מערכת פנימית לניהול שגרת הקורס. הגישה אליה מוגבלת למשתתפי הקורס ולצוות שקיבלו קוד הזמנה.</p>
          <h2>איזה מידע נאסף</h2>
          <ul>
            <li>מחשבון Google: כתובת דוא״ל ומזהה חשבון לצורך כניסה בלבד. לא נאספות תמונת פרופיל או אנשי קשר.</li>
            <li>פרטי הרשמה: שם פרטי, שם משפחה, צוות, פלוגה ותפקידים.</li>
            <li>תוכן שהמשתמשים יוצרים: יומן אישי, סיכומים שבועיים, תזכורות, סימוני השלמה וקריאה, ותמונות וסרטונים שהועלו לגלריה.</li>
            <li>מכשירים שאישרו התראות: כתובת שירות ההתראות של הדפדפן ומפתחות ההצפנה שלו.</li>
          </ul>
          <h2>מידע מ-Google</h2>
          <ul>
            <li>
              Google Calendar (קריאה בלבד): מנהלי צוות ופלוגה יכולים לחבר יומן אחד. האירועים שלו מוצגים לחברי הצוות או הפלוגה בלבד. המערכת לא כותבת ליומן.
            </li>
            <li>
              Google Drive (הרשאת drive.file): מנהל המערכת מחבר חשבון גדודי אחד. המערכת ניגשת רק לקבצים ולתיקיות שהיא עצמה יצרה, ושומרת בו את המדיה שהועלתה. לא
              נוצרים קישורים ציבוריים.
            </li>
            <li>השימוש במידע שמתקבל מממשקי Google עומד במדיניות נתוני המשתמשים של שירותי Google API, כולל דרישות השימוש המוגבל (Limited Use).</li>
          </ul>
          <h2>מי רואה מה</h2>
          <ul>
            <li>יומן אישי וסיכומים שבועיים גלויים לבעליהם בלבד. גם מנהלים ומנהל המערכת אינם יכולים לקרוא אותם.</li>
            <li>מדיה שלא אושרה גלויה רק למעלה ולמנהל המערכת. מדיה שאושרה גלויה למשתתפי הקורס.</li>
            <li>
              המידע לא נמכר, לא משמש לפרסום ולא מועבר לצדדים שלישיים, מלבד ספקי התשתית: Supabase (מסד נתונים), Vercel (אירוח) ו-Google (Drive, Calendar וכניסה).
            </li>
          </ul>
          <h2>אבטחה ושמירה</h2>
          <p>
            התקשורת מוצפנת (HTTPS). אסימוני הגישה ל-Google נשמרים מוצפנים בשרת ואינם נשלחים לדפדפן. ההרשאות נאכפות גם במסד הנתונים. המידע נשמר למשך הקורס
            ולתקופה שתיקבע על ידי צוות הקורס, ולאחר מכן יימחק.
          </p>
          <h2>הזכויות שלכם</h2>
          <p>אפשר לבקש עיון, תיקון או מחיקה של המידע שלכם. אפשר לבטל את גישת מצפן לחשבון Google בכל עת דרך הגדרות החשבון: myaccount.google.com/permissions.</p>
        </>
      }
      en={
        <>
          <h2>Privacy Policy (English summary)</h2>
          <p>Matzpen is an internal course-management app for invited course participants and staff.</p>
          <ul>
            <li>Google sign-in: we receive your email address and account ID only, to identify you. We do not request your profile photo or contacts.</li>
            <li>
              Google Calendar (read-only): a team or company manager may connect one calendar. Its events are shown only to members of that team or company.
              Matzpen never writes to calendars.
            </li>
            <li>
              Google Drive (drive.file scope): the administrator connects one battalion account. Matzpen can access only the files and folders it creates there,
              to store gallery media. No public links are created.
            </li>
            <li>
              Matzpen&apos;s use and transfer of information received from Google APIs adheres to the Google API Services User Data Policy, including the
              Limited Use requirements.
            </li>
            <li>
              Google data is not sold, used for advertising, used to train AI models or shared with third parties other than the infrastructure providers needed
              to run the app (Supabase, Vercel, Google).
            </li>
            <li>Personal journals are visible only to their author. Unapproved media is visible only to its uploader and the administrator.</li>
            <li>
              OAuth tokens are encrypted at rest and never sent to browsers. Data is kept for the duration of the course and the retention period set by course
              staff, then deleted.
            </li>
            <li>You can request access, correction or deletion of your data, and revoke Matzpen&apos;s access at myaccount.google.com/permissions.</li>
          </ul>
        </>
      }
    />
  )
}
