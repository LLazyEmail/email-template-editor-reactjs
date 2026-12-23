import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  addElement,
  addMember,
  addTreeNode,
  createTemplate,
  createWorkspace,
  deleteElement,
  deleteTemplate,
  deleteTreeNode,
  deleteWorkspace,
  generate,
  getAllElements,
  getCurrentUser,
  getSentEmail,
  getTemplate,
  getTree,
  listMembers,
  listSentEmails,
  listTemplates,
  listWorkspaces,
  login,
  logout,
  register,
  removeMember,
  renameTemplate,
  renameWorkspace,
  saveTree,
  sendEmail,
  updateElement,
  updateTreeNode,
} from "./main";

vi.mock("axios", () => {
  const instance = {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
    create: vi.fn(() => instance),
  };
  return { default: instance };
});

const http = vi.mocked(axios);
// Read now: beforeEach clears the calls.
const createOptions = vi.mocked(axios.create).mock.calls[0]?.[0];
const W1 = `${API_URL}/workspaces/w1`;
const T1 = `${API_URL}/templates/t1`;

beforeEach(() => {
  vi.clearAllMocks();
  for (const method of ["get", "post", "put", "patch", "delete"] as const) {
    http[method].mockResolvedValue({ data: { ok: method } });
  }
});

describe("api client", () => {
  it("talks to the dev backend by default", () => {
    expect(API_URL).toBe("http://localhost:9000");
  });

  it("sends the session cookie with every request", () => {
    expect(createOptions).toEqual({ withCredentials: true });
  });

  it("registers, signs in and out, and reads the current user", async () => {
    const ada = { email: "ada@example.com", password: "correct horse" };
    await expect(register({ ...ada, name: "Ada" })).resolves.toEqual({ ok: "post" });
    expect(http.post).toHaveBeenCalledWith(`${API_URL}/auth/register`, { ...ada, name: "Ada" });

    await expect(login(ada)).resolves.toEqual({ ok: "post" });
    expect(http.post).toHaveBeenCalledWith(`${API_URL}/auth/login`, ada);

    await expect(getCurrentUser()).resolves.toEqual({ ok: "get" });
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/auth/me`);

    await logout();
    expect(http.post).toHaveBeenCalledWith(`${API_URL}/auth/logout`);
  });

  it("manages workspaces and their members", async () => {
    await expect(listWorkspaces()).resolves.toEqual({ ok: "get" });
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/workspaces`);
    await createWorkspace({ name: "Kitchen" });
    expect(http.post).toHaveBeenCalledWith(`${API_URL}/workspaces`, { name: "Kitchen" });
    await renameWorkspace("w1", { name: "Bakery" });
    expect(http.patch).toHaveBeenCalledWith(W1, { name: "Bakery" });
    await deleteWorkspace("w1");
    expect(http.delete).toHaveBeenCalledWith(W1);

    await listMembers("w1");
    expect(http.get).toHaveBeenCalledWith(`${W1}/members`);
    await addMember("w1", { email: "bob@example.com" });
    expect(http.post).toHaveBeenCalledWith(`${W1}/members`, { email: "bob@example.com" });
    await removeMember("w1", "u2");
    expect(http.delete).toHaveBeenCalledWith(`${W1}/members/u2`);
  });

  it("lists, creates, reads, renames and deletes templates", async () => {
    await expect(listTemplates()).resolves.toEqual({ ok: "get" });
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/templates`);

    await expect(createTemplate({ name: "Weekly" })).resolves.toEqual({ ok: "post" });
    expect(http.post).toHaveBeenCalledWith(`${API_URL}/templates`, { name: "Weekly" });

    await getTemplate("t1");
    expect(http.get).toHaveBeenCalledWith(T1);

    await renameTemplate("t1", { name: "Monthly" });
    expect(http.patch).toHaveBeenCalledWith(T1, { name: "Monthly" });

    await deleteTemplate("t1");
    expect(http.delete).toHaveBeenCalledWith(T1);
  });

  it("URL-encodes the template id", async () => {
    await getTree("a/b");
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/templates/a%2Fb/tree`);
  });

  it("generate resolves to the link from the response", async () => {
    http.post.mockResolvedValueOnce({ data: { url: "http://localhost:9000/t1.html" } });

    await expect(generate("t1")).resolves.toBe("http://localhost:9000/t1.html");
    expect(http.post).toHaveBeenCalledWith(`${T1}/generate`);
  });

  it("reads and saves the template's tree", async () => {
    await expect(getTree("t1")).resolves.toEqual({ ok: "get" });
    expect(http.get).toHaveBeenCalledWith(`${T1}/tree`);

    const treeData = [{ title: "root", key: "1", value: "<p>hi</p>", children: [] }];
    await saveTree("t1", { treeData });
    expect(http.put).toHaveBeenCalledWith(`${T1}/tree`, { treeData });
  });

  it("sends the node key in the path, URL-encoded, and the rest as the body", async () => {
    await updateTreeNode("t1", { key: "a/b c", title: "T", value: "V" });
    expect(http.patch).toHaveBeenCalledWith(`${T1}/tree/nodes/a%2Fb%20c`, {
      title: "T",
      value: "V",
    });

    await deleteTreeNode("t1", { key: "2026-01-01T00:00:00.000Z1" });
    expect(http.delete).toHaveBeenCalledWith(`${T1}/tree/nodes/2026-01-01T00%3A00%3A00.000Z1`);
  });

  it("adds a tree node with the whole payload", async () => {
    const node = { parentKey: "1", item: { key: "2", title: "T", value: "V", children: [] } };
    await addTreeNode("t1", node);
    expect(http.post).toHaveBeenCalledWith(`${T1}/tree/nodes`, node);
  });

  it("manages the template's elements", async () => {
    await getAllElements("t1");
    expect(http.get).toHaveBeenCalledWith(`${T1}/elements`);

    await addElement("t1", { key: "k", title: "T", value: "V" });
    expect(http.post).toHaveBeenCalledWith(`${T1}/elements`, {
      key: "k",
      title: "T",
      value: "V",
    });

    await updateElement("t1", { key: "k#1", title: "T2", value: "V2" });
    expect(http.patch).toHaveBeenCalledWith(`${T1}/elements/k%231`, {
      title: "T2",
      value: "V2",
    });

    await deleteElement("t1", { key: "k#1" });
    expect(http.delete).toHaveBeenCalledWith(`${T1}/elements/k%231`);
  });

  it("sends a template and reads the sent-emails log", async () => {
    const body = { to: ["a@example.com"], subject: "Hi" };
    await expect(sendEmail("t1", body)).resolves.toEqual({ ok: "post" });
    expect(http.post).toHaveBeenCalledWith(`${T1}/send`, body);

    await listSentEmails();
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/sent-emails`);

    await getSentEmail("s 1");
    expect(http.get).toHaveBeenCalledWith(`${API_URL}/sent-emails/s%201`);
  });

  it("passes backend errors to the caller", async () => {
    const error = Object.assign(new Error("Request failed with status code 404"), {
      response: { data: { error: { code: "NOT_FOUND", message: "No such node" } } },
    });
    http.delete.mockRejectedValueOnce(error);

    await expect(deleteTreeNode("t1", { key: "missing" })).rejects.toBe(error);
  });
});
