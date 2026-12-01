import React from "react";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import EmailFrame from "./EmailFrame";

test("renders the HTML in a fully sandboxed iframe that sends no referrer", () => {
  render(<EmailFrame html="<p>Hi</p>" title="Sent email" className="extra" />);

  const frame = screen.getByTitle("Sent email");
  expect(frame).toHaveAttribute("srcdoc", "<p>Hi</p>");
  expect(frame).toHaveAttribute("sandbox", "");
  expect(frame).toHaveAttribute("referrerpolicy", "no-referrer");
  expect(frame).toHaveClass("email-frame", "extra");
});
