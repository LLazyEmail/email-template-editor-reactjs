import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import AddRootElementForm from "./AddRootElementForm";

const renderForm = () => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(<AddRootElementForm onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel, user: userEvent.setup() };
};

describe("AddRootElementForm edge cases", () => {
  it("starts with an empty value", () => {
    renderForm();

    expect(screen.getByLabelText("Value")).toHaveValue("");
  });

  it("keeps HTML exactly as typed, including quotes and placeholders", async () => {
    const { onSubmit, user } = renderForm();
    const html = '<table class="wrap">{{content}}</table>';

    await user.click(screen.getByLabelText("Value"));
    await user.paste(html);
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ value: html }));
  });

  it("keeps multi-line HTML with its line breaks", async () => {
    const { onSubmit, user } = renderForm();
    const html = "<table>\n  <tr><td>Hi</td></tr>\n</table>";

    await user.click(screen.getByLabelText("Value"));
    await user.paste(html);
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ value: html }));
  });

  it("currently submits a value made only of spaces (required does not reject whitespace)", async () => {
    const { onSubmit, user } = renderForm();

    // antd's `required` rule treats whitespace-only input as filled unless `whitespace: true`
    // is set; record the current behaviour so a change to it is deliberate.
    await user.type(screen.getByLabelText("Value"), "   ");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ value: "   " }));
  });

  it("clears the value on Reset and then refuses to submit", async () => {
    const { onSubmit, user } = renderForm();

    await user.type(screen.getByLabelText("Value"), "<p>root</p>");
    await user.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => expect(screen.getByLabelText("Value")).toHaveValue(""));
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Submit" }));
    expect(await screen.findByText(/required/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not cancel when submitting", async () => {
    const { onCancel, user } = renderForm();

    await user.type(screen.getByLabelText("Value"), "<p>root</p>");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(screen.getByLabelText("Value")).toHaveValue("<p>root</p>"));
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("cancels without validating an empty form", async () => {
    const { onSubmit, onCancel, user } = renderForm();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.queryByText(/required/i)).not.toBeInTheDocument();
  });
});
