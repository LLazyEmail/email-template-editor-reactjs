import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TemplateTree } from "../../../../types";
import EditElementForm from "./EditElementForm";

const data: TemplateTree = {
  key: "2",
  title: "{{intro}}",
  value: "<p>Hello</p>",
  children: [],
};

const renderForm = (node: TemplateTree = data) => {
  const onSubmit = vi.fn();
  const onCancel = vi.fn();
  render(<EditElementForm data={node} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel, user: userEvent.setup() };
};

describe("TemplateTree EditElementForm", () => {
  it("fills the title and HTML from the node being edited", () => {
    renderForm();

    expect(screen.getByLabelText("Title")).toHaveValue("{{intro}}");
    expect(screen.getByLabelText("Value")).toHaveValue("<p>Hello</p>");
  });

  it("submits the edited title and HTML together with the node's key", async () => {
    const { onSubmit, user } = renderForm();

    const title = screen.getByLabelText("Title");
    await user.clear(title);
    await user.type(title, "2");
    const value = screen.getByLabelText("Value");
    await user.clear(value);
    await user.type(value, "<p>Hi</p>");
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        key: "2",
        title: "2",
        value: "<p>Hi</p>",
      }),
    );
  });

  it("keeps the key of the node even when the form has no key field", async () => {
    const { onSubmit, user } = renderForm({ ...data, key: "node-with-dashes" });

    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit.mock.calls[0][0].key).toBe("node-with-dashes");
  });

  it("allows an empty HTML value, since a node may only hold a placeholder", async () => {
    const { onSubmit, user } = renderForm();

    await user.clear(screen.getByLabelText("Value"));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ key: "2", title: "{{intro}}", value: "" }),
    );
  });

  it("does not submit an empty title", async () => {
    const { onSubmit, user } = renderForm();

    await user.clear(screen.getByLabelText("Title"));
    await user.click(screen.getByRole("button", { name: "Submit" }));

    expect(await screen.findByText(/required/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("resets both fields back to the node's original values", async () => {
    const { user } = renderForm();

    await user.clear(screen.getByLabelText("Title"));
    await user.type(screen.getByLabelText("Title"), "Changed");
    await user.clear(screen.getByLabelText("Value"));
    await user.type(screen.getByLabelText("Value"), "<b>Changed</b>");
    await user.click(screen.getByRole("button", { name: "Reset" }));

    await waitFor(() => expect(screen.getByLabelText("Title")).toHaveValue("{{intro}}"));
    expect(screen.getByLabelText("Value")).toHaveValue("<p>Hello</p>");
  });

  it("does not submit when Reset is clicked", async () => {
    const { onSubmit, user } = renderForm();

    await user.click(screen.getByRole("button", { name: "Reset" }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("calls onCancel without submitting", async () => {
    const { onSubmit, onCancel, user } = renderForm();

    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows an empty value when the node has none", () => {
    renderForm({ ...data, value: "" });

    expect(screen.getByLabelText("Value")).toHaveValue("");
  });
});
