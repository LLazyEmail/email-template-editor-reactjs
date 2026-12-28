import { beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api/main";
import type { TreeNodeData } from "../api/main.types";
import { createEditorTools, findNode, freePlaceholders, type EditorToolsOptions } from "./tools";

vi.mock("../api/main", () => ({
  getTree: vi.fn(),
  getAllElements: vi.fn(),
  saveTree: vi.fn(() => Promise.resolve({})),
  addTreeNode: vi.fn(() => Promise.resolve({})),
  updateTreeNode: vi.fn(() => Promise.resolve({})),
  deleteTreeNode: vi.fn(() => Promise.resolve({})),
  addElement: vi.fn(() => Promise.resolve({})),
  updateElement: vi.fn(() => Promise.resolve({})),
  deleteElement: vi.fn(() => Promise.resolve({})),
  generate: vi.fn(() => Promise.resolve("http://localhost:9000/template.html")),
}));

const tree = (): TreeNodeData[] => [
  {
    key: "root",
    title: "root",
    value: "<table>{{content}}{{footer}}</table>",
    children: [{ key: "child", title: "{{content}}", value: "<p>Hi</p>", children: [] }],
  },
];

const elements = [{ key: "el1", title: "Heading", value: "<h1>{{title}}</h1>" }];

function setup(overrides: Partial<EditorToolsOptions> = {}) {
  const options = {
    templateId: "t1",
    confirm: vi.fn(() => Promise.resolve(true)),
    onChange: vi.fn(),
    ...overrides,
  };
  const tools = createEditorTools(options);
  const call = (name: string, input: unknown) =>
    tools[name].execute!(input, { toolCallId: "call-1", messages: [], context: {} });
  return { options, call };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getTree).mockResolvedValue(tree());
  vi.mocked(api.getAllElements).mockResolvedValue(elements);
});

describe("helpers", () => {
  it("treats a node without children as a leaf", () => {
    const leaf = { key: "leaf", title: "leaf", value: "{{a}}" } as TreeNodeData;
    expect(freePlaceholders(leaf)).toEqual(["{{a}}"]);
  });

  it("finds nested nodes and returns undefined for unknown or childless nodes", () => {
    const nodes: TreeNodeData[] = [
      { key: "a", title: "a", value: "" } as TreeNodeData,
      {
        key: "b",
        title: "b",
        value: "",
        children: [{ key: "c", title: "c", value: "", children: [] }],
      },
    ];
    expect(findNode(nodes, "c")?.key).toBe("c");
    expect(findNode(nodes, "a")?.key).toBe("a");
    expect(findNode(nodes, "missing")).toBeUndefined();
  });
});

describe("get_tree", () => {
  it("treats a child with an empty title as unrendered", async () => {
    vi.mocked(api.getTree).mockResolvedValue([
      {
        key: "root",
        title: "root",
        value: "{{a}}",
        children: [{ key: "blank", title: "", value: "", children: [] }],
      },
    ]);
    const { call } = setup();
    const result = (await call("get_tree", {})) as { tree: { children: object[] }[] };
    expect(result.tree[0].children).toEqual([
      expect.objectContaining({ key: "blank", notRendered: true }),
    ]);
  });

  it("shortens long HTML to a preview and handles nodes without children", async () => {
    const long = `<div>${"y".repeat(300)}</div>`;
    vi.mocked(api.getTree).mockResolvedValue([
      { key: "root", title: "root", value: long } as TreeNodeData,
    ]);
    const { call } = setup();
    const result = (await call("get_tree", {})) as {
      tree: { valuePreview: string; valueLength: number; children: unknown[] }[];
    };
    expect(result.tree[0].valuePreview).toBe(`${long.slice(0, 120)}…`);
    expect(result.tree[0].valueLength).toBe(long.length);
    expect(result.tree[0].children).toEqual([]);
  });
});

describe("get_node", () => {
  it("returns the full HTML of a small node", async () => {
    const { call } = setup();
    expect(await call("get_node", { key: "child" })).toEqual({
      ok: true,
      node: {
        key: "child",
        title: "{{content}}",
        valueLength: "<p>Hi</p>".length,
        placeholders: [],
        freePlaceholders: [],
        childKeys: [],
        value: "<p>Hi</p>",
      },
    });
  });

  it("lists child keys and copes with a node that has no children field", async () => {
    vi.mocked(api.getTree).mockResolvedValue([
      {
        key: "root",
        title: "root",
        value: "{{a}}",
        children: [{ key: "k1", title: "{{a}}", value: "" }],
      } as TreeNodeData,
    ]);
    const { call } = setup();
    expect(await call("get_node", { key: "root" })).toMatchObject({
      ok: true,
      node: { childKeys: ["k1"], value: "{{a}}" },
    });
    const bare = (await call("get_node", { key: "k1" })) as { node: { childKeys: string[] } };
    expect(bare.node.childKeys).toEqual([]);
  });

  it("reports an unknown node", async () => {
    const { call } = setup();
    expect(await call("get_node", { key: "nope" })).toEqual({
      ok: false,
      error: 'Node "nope" not found',
    });
  });

  it("limits search snippets to five occurrences", async () => {
    const value = Array.from({ length: 7 }, (_, i) => `item${i} NEEDLE ${"z".repeat(500)}`).join(
      "",
    );
    vi.mocked(api.getTree).mockResolvedValue([{ key: "big", title: "big", value, children: [] }]);
    const { call } = setup();
    const result = (await call("get_node", { key: "big", search: "NEEDLE" })) as {
      node: { matches: number; snippets: string[] };
    };
    expect(result.node.matches).toBe(7);
    expect(result.node.snippets).toHaveLength(5);
  });
});

describe("get_element", () => {
  it("describes a single element read in the activity log", async () => {
    const onToolEvent = vi.fn();
    const { call } = setup({ onToolEvent });
    expect(await call("get_element", { keys: ["el1"] })).toEqual({ ok: true, elements });
    expect(onToolEvent).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, summary: "Read element el1" }),
    );
  });

  it("describes a multi-element read in the activity log", async () => {
    vi.mocked(api.getAllElements).mockResolvedValue([
      ...elements,
      { key: "el2", title: "Footer", value: "<p>f</p>" },
    ]);
    const onToolEvent = vi.fn();
    const { call } = setup({ onToolEvent });
    await call("get_element", { keys: ["el1", "el2"] });
    expect(onToolEvent).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, summary: "Read 2 elements" }),
    );
  });
});

describe("create_root", () => {
  it("creates the root node when the tree is empty", async () => {
    vi.mocked(api.getTree).mockResolvedValue([]);
    const onToolEvent = vi.fn();
    const { call, options } = setup({ onToolEvent });
    expect(await call("create_root", { value: "<table>{{content}}</table>" })).toEqual({
      ok: true,
    });
    expect(api.saveTree).toHaveBeenCalledWith("t1", {
      treeData: [
        {
          title: "root",
          key: expect.any(String),
          value: "<table>{{content}}</table>",
          children: [],
        },
      ],
    });
    expect(options.onChange).toHaveBeenCalledWith("tree");
    expect(onToolEvent).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, summary: "Created the root node" }),
    );
  });
});

describe("adding nodes", () => {
  it("says when no placeholder is free", async () => {
    vi.mocked(api.getTree).mockResolvedValue([
      {
        key: "root",
        title: "root",
        value: "{{only}}",
        children: [{ key: "c", title: "{{only}}", value: "", children: [] }],
      },
    ]);
    const { call } = setup();
    const result = (await call("add_html_node", {
      parentKey: "root",
      title: "{{only}}",
      value: "<p/>",
    })) as { error: string };
    expect(result.error).toContain("already filled");
    expect(result.error).toContain("Free placeholders there: none.");
  });

  it("add_html_node reports an unknown parent", async () => {
    const { call } = setup();
    expect(
      await call("add_html_node", { parentKey: "ghost", title: "{{footer}}", value: "" }),
    ).toEqual({ ok: false, error: 'Parent node "ghost" not found' });
    expect(api.addTreeNode).not.toHaveBeenCalled();
  });

  it("add_element_node reports an unknown parent", async () => {
    const { call } = setup();
    expect(
      await call("add_element_node", {
        parentKey: "ghost",
        elementKey: "el1",
        title: "{{footer}}",
      }),
    ).toEqual({ ok: false, error: 'Parent node "ghost" not found' });
    expect(api.addTreeNode).not.toHaveBeenCalled();
  });

  it("add_element_node reports an unknown library element", async () => {
    const { call, options } = setup();
    expect(
      await call("add_element_node", {
        parentKey: "root",
        elementKey: "ghost",
        title: "{{footer}}",
      }),
    ).toEqual({ ok: false, error: 'Element "ghost" not found' });
    expect(api.addTreeNode).not.toHaveBeenCalled();
    expect(options.onChange).not.toHaveBeenCalled();
  });
});

describe("update_node", () => {
  it("requires a new title or value", async () => {
    const { call } = setup();
    expect(await call("update_node", { key: "child" })).toEqual({
      ok: false,
      error: "Pass a new title or value",
    });
    expect(api.getTree).not.toHaveBeenCalled();
    expect(api.updateTreeNode).not.toHaveBeenCalled();
  });

  it("reports an unknown node", async () => {
    const { call } = setup();
    expect(await call("update_node", { key: "ghost", title: "x" })).toEqual({
      ok: false,
      error: 'Node "ghost" not found',
    });
    expect(api.updateTreeNode).not.toHaveBeenCalled();
  });

  it("renames a node and keeps its HTML", async () => {
    const { call } = setup();
    expect(await call("update_node", { key: "child", title: "{{footer}}" })).toEqual({ ok: true });
    expect(api.updateTreeNode).toHaveBeenCalledWith("t1", {
      key: "child",
      title: "{{footer}}",
      value: "<p>Hi</p>",
    });
  });
});

describe("edit_node_text", () => {
  it("reports an unknown node", async () => {
    const { call } = setup();
    expect(await call("edit_node_text", { key: "ghost", find: "a", replace: "b" })).toEqual({
      ok: false,
      error: 'Node "ghost" not found',
    });
    expect(api.updateTreeNode).not.toHaveBeenCalled();
  });
});

describe("delete_node", () => {
  it("reports an unknown node without asking the user", async () => {
    const { call, options } = setup();
    expect(await call("delete_node", { key: "ghost" })).toEqual({
      ok: false,
      error: 'Node "ghost" not found',
    });
    expect(options.confirm).not.toHaveBeenCalled();
    expect(api.deleteTreeNode).not.toHaveBeenCalled();
  });

  it("counts children in the confirmation, including nodes without a children field", async () => {
    vi.mocked(api.getTree).mockResolvedValue([
      {
        key: "root",
        title: "root",
        value: "{{a}}{{b}}",
        children: [
          {
            key: "p",
            title: "{{a}}",
            value: "{{x}}",
            children: [{ key: "q", title: "{{x}}", value: "", children: [] }],
          },
          { key: "leaf", title: "{{b}}", value: "" } as TreeNodeData,
        ],
      },
    ]);
    const { call, options } = setup();
    await call("delete_node", { key: "p" });
    expect(options.confirm).toHaveBeenLastCalledWith('Delete node "{{a}}" and 1 child node(s)?');
    await call("delete_node", { key: "leaf" });
    expect(options.confirm).toHaveBeenLastCalledWith('Delete node "{{b}}" and 0 child node(s)?');
    expect(api.deleteTreeNode).toHaveBeenCalledTimes(2);
  });
});

describe("create_element", () => {
  it("adds the element and returns its new key", async () => {
    const { call, options } = setup();
    const result = await call("create_element", { title: "Footer", value: "<p>bye</p>" });
    expect(result).toEqual({ ok: true, key: expect.any(String) });
    expect(options.onChange).toHaveBeenCalledWith("elements");
  });
});

describe("update_element", () => {
  it("reports an unknown element", async () => {
    const { call } = setup();
    expect(await call("update_element", { key: "ghost", title: "x" })).toEqual({
      ok: false,
      error: 'Element "ghost" not found',
    });
    expect(api.updateElement).not.toHaveBeenCalled();
  });

  it("changes only the HTML when no title is passed", async () => {
    const { call, options } = setup();
    expect(await call("update_element", { key: "el1", value: "<h2>New</h2>" })).toEqual({
      ok: true,
    });
    expect(api.updateElement).toHaveBeenCalledWith("t1", {
      key: "el1",
      title: "Heading",
      value: "<h2>New</h2>",
    });
    expect(options.onChange).toHaveBeenCalledWith("elements");
  });

  it("changes both title and HTML", async () => {
    const { call } = setup();
    await call("update_element", { key: "el1", title: "Sub", value: "<h2>Sub</h2>" });
    expect(api.updateElement).toHaveBeenCalledWith("t1", {
      key: "el1",
      title: "Sub",
      value: "<h2>Sub</h2>",
    });
  });
});

describe("delete_element", () => {
  it("reports an unknown element without asking the user", async () => {
    const { call, options } = setup();
    expect(await call("delete_element", { key: "ghost" })).toEqual({
      ok: false,
      error: 'Element "ghost" not found',
    });
    expect(options.confirm).not.toHaveBeenCalled();
    expect(api.deleteElement).not.toHaveBeenCalled();
  });

  it("keeps the element when the user declines", async () => {
    const { call, options } = setup({ confirm: vi.fn(() => Promise.resolve(false)) });
    expect(await call("delete_element", { key: "el1" })).toEqual({
      ok: false,
      error: "The user declined this deletion",
    });
    expect(options.confirm).toHaveBeenCalledWith('Delete element "Heading" from the library?');
    expect(api.deleteElement).not.toHaveBeenCalled();
    expect(options.onChange).not.toHaveBeenCalled();
  });
});

describe("generate", () => {
  it("reports a backend failure in the activity log instead of a link", async () => {
    vi.mocked(api.generate).mockRejectedValueOnce(new Error("Backend unavailable"));
    const onToolEvent = vi.fn();
    const { call } = setup({ onToolEvent });
    expect(await call("generate", {})).toEqual({ ok: false, error: "Backend unavailable" });
    expect(onToolEvent).toHaveBeenCalledWith(
      expect.objectContaining({ toolName: "generate", ok: false, summary: "Backend unavailable" }),
    );
  });
});

describe("compose_blocks", () => {
  it("logs a failed compose as adding zero blocks", async () => {
    vi.mocked(api.getTree).mockResolvedValue([]);
    const onToolEvent = vi.fn();
    const { call } = setup({ onToolEvent });
    const result = await call("compose_blocks", { blocks: [{ elementKey: "el1" }] });
    expect(result).toEqual({
      ok: false,
      error: "The tree is empty; create the root node first with create_root",
    });
    expect(onToolEvent).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });

  it("logs an unknown parent as adding zero blocks", async () => {
    const onToolEvent = vi.fn();
    const { call } = setup({ onToolEvent });
    const result = await call("compose_blocks", {
      parentKey: "ghost",
      blocks: [{ elementKey: "el1" }],
    });
    expect(result).toEqual({ ok: false, error: 'Parent node "ghost" not found' });
    expect(onToolEvent).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
  });
});
