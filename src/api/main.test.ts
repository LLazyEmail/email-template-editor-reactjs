import axios from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  addElement,
  addTreeNode,
  createTemplate,
  deleteElement,
  deleteTemplate,
  deleteTreeNode,
  generate,
  getAllElements,
  getSentEmail,
  getTemplate,
  getTree,
  listSentEmails,
  listTemplates,
  renameTemplate,
  saveTree,
  sendEmail,
  updateElement,
  updateTreeNode,
} from "./main";

vi.mock("axios", () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

const http = vi.mocked(axios);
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
