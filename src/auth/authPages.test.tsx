import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCurrentUser, login, register } from "@/api/main";
import { queryKeys } from "@/queries/keys";
import { renderWithQueryClient } from "@/test/renderWithQueryClient";
import LoginPage from "./LoginPage";
import RegisterPage from "./RegisterPage";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

vi.mock("@/api/main", () => ({ getCurrentUser: vi.fn(), login: vi.fn(), register: vi.fn() }));

const ada = { id: "u1", email: "ada@example.com", name: "Ada" };
const apiError = (status: number, message: string) => ({
  response: { status, data: { error: { message } } },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCurrentUser).mockRejectedValue(apiError(401, "Sign in to continue"));
});

describe("LoginPage", () => {
  const submit = async (email: string, password: string) => {
    const user = userEvent.setup();
    if (email) await user.type(screen.getByLabelText("Email"), email);
    if (password) await user.type(screen.getByLabelText("Password"), password);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
  };

  it("signs in, drops the previous user's data and goes to the next page", async () => {
    vi.mocked(login).mockResolvedValue(ada);
    const { queryClient } = renderWithQueryClient(<LoginPage nextPath="/templates/t1" />);
    queryClient.setQueryData(queryKeys.templates.list("w1"), []);

    await submit("ada@example.com", "correct horse");

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/templates/t1"));
    expect(login).toHaveBeenCalledWith({ email: "ada@example.com", password: "correct horse" });
    expect(queryClient.getQueryData(queryKeys.templates.list("w1"))).toBeUndefined();
  });

  it("shows why signing in failed and stays", async () => {
    vi.mocked(login).mockRejectedValue(apiError(401, "Wrong email or password"));
    renderWithQueryClient(<LoginPage nextPath="/templates" />);

    await submit("ada@example.com", "nope");

    expect(await screen.findByText("Wrong email or password")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("asks for both fields", async () => {
    renderWithQueryClient(<LoginPage nextPath="/templates" />);
    await submit("", "");
    expect(await screen.findByText("Enter your email address")).toBeInTheDocument();
    expect(await screen.findByText("Enter your password")).toBeInTheDocument();
    expect(login).not.toHaveBeenCalled();
  });

  it("sends someone who is already signed in on their way", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(ada);
    renderWithQueryClient(<LoginPage nextPath="/sent" />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/sent"));
  });

  it("links to the sign-up page with the same next page", () => {
    renderWithQueryClient(<LoginPage nextPath="/sent" />);
    expect(screen.getByRole("link", { name: "Create one" })).toHaveAttribute(
      "href",
      "/register?next=%2Fsent",
    );
  });
});

describe("RegisterPage", () => {
  it("creates the account and goes to the next page", async () => {
    const user = userEvent.setup();
    vi.mocked(register).mockResolvedValue(ada);
    renderWithQueryClient(<RegisterPage nextPath="/templates" />);

    await user.type(screen.getByLabelText("Name"), "Ada");
    await user.type(screen.getByLabelText("Email"), "ada@example.com");
    await user.type(screen.getByLabelText("Password"), "correct horse");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/templates"));
    expect(register).toHaveBeenCalledWith({
      name: "Ada",
      email: "ada@example.com",
      password: "correct horse",
    });
  });

  it("rejects a short password before asking the server", async () => {
    const user = userEvent.setup();
    renderWithQueryClient(<RegisterPage nextPath="/templates" />);
    await user.type(screen.getByLabelText("Password"), "short");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Use at least 8 characters")).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });
});
