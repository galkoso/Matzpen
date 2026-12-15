// @vitest-environment jsdom
import React from "react"
import { it, expect } from "vitest"
import { render, screen, fireEvent } from "@testing-library/react"
import { Registration } from "../src/components/registration"
it("keeps the registration form open until required fields are entered", async () => {
  render(
    <Registration
      submit={() => {
        throw Error("invalid submission")
      }}
    />,
  )
  fireEvent.click(screen.getByRole("button", { name: "השלמת הרשמה" }))
  expect(await screen.findAllByText("שדה חובה")).toHaveLength(3)
})
it("labels and derives announcement audiences from organizational membership", async () => {
  const { audienceName, audiencesOf, noticeForm } = await import("../src/components/announcements")
  const org = {
    teams: [{ id: 3, name: "צוות 3", company_id: 2 }],
    companies: [{ id: 2, name: "ברק", battalion_id: 1, color: "#123456" }],
  } as unknown as Parameters<typeof audienceName>[1]
  expect(audiencesOf(3, org)).toEqual(["team:3", "company:2", "battalion:1"])
  expect(audienceName("company:2", org)).toBe("פלוגת ברק")
  expect(audienceName("battalion:1", org)).toBe("כל הגדוד")
  expect(noticeForm.safeParse({ destination: "team:3", title: " ", body: "x", important: false }).success).toBe(false)
  expect(noticeForm.safeParse({ destination: "team:0", title: "a", body: "x", important: false }).success).toBe(false)
  expect(noticeForm.safeParse({ destination: "team:3", title: "a", body: "x", important: true }).success).toBe(true)
})
