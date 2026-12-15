import { Input } from "./ui/input"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { registration } from "../modules/validation"
import { Button } from "./ui/button"
export function Registration({ submit }: { submit: (v: Record<string, string>) => void }) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(registration) })
  return (
    <form onSubmit={handleSubmit(submit)} className="stack">
      <h2>הצטרפות לקורס</h2>
      {(
        [
          ["first", "שם פרטי"],
          ["last", "שם משפחה"],
          ["code", "קוד הזמנה"],
        ] as const
      ).map(([k, label]) => (
        <label key={k}>
          {label}
          <Input {...register(k)} maxLength={120} autoComplete="off" />
          {errors[k] && <small className="danger">שדה חובה</small>}
        </label>
      ))}
      <Button>השלמת הרשמה</Button>
    </form>
  )
}
