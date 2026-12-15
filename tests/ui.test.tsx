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
