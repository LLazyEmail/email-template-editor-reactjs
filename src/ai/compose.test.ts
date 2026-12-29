import { describe, expect, it } from "vitest";
import type { Element, TreeNodeData } from "../api/main.types";
import { composeBlocks, replaceNode, type ComposeInput } from "./compose";

const library: Element[] = [
  { key: "divider", title: "Divider", value: "<hr />" },
  { key: "card", title: "Card", value: "<p>{{title}} {{body}}</p>" },
  { key: "row", title: "Row", value: "<div>{{left}}{{right}}</div>" },
];

const child = (key: string, title: string, children?: TreeNodeData[]): TreeNodeData => ({
  key,
  title,
  value: "",
  ...(children ? { children } : {}),
});

const root = (value: string, children?: TreeNodeData[]): TreeNodeData => ({
  ...child("root", "root", children),
  value,
});

function compose(parent: TreeNodeData, input: ComposeInput) {
  const result = composeBlocks(parent, library, input);
  if (!result.ok) throw new Error(result.errors.join("\n"));
  return result;
}

describe("composeBlocks", () => {
  it("uses the last occurrence of a repeated placeholder as the default insertion point", () => {
    const parent = root("<header>{{intro}}</header><main>{{end}}</main><footer>{{intro}}</footer>");
    const result = compose(parent, { blocks: [{ elementKey: "divider" }] });

    expect(result.parent.value).toBe(
      "<header>{{intro}}</header><main>{{end}}</main><footer>{{intro}}\n{{block1}}</footer>",
    );
    expect(result.added).toEqual([
      { key: result.parent.children![0].key, title: "{{block1}}", elementKey: "divider" },
    ]);
    expect(result.removedCount).toBe(0);
  });

  it("fills a free placeholder on a parent without a children list", () => {
    const parent = root("<main>{{content}}</main>");
    const result = compose(parent, { blocks: [{ elementKey: "divider" }] });

    expect(result.parent.value).toBe(parent.value);
    expect(result.parent.children).toMatchObject([{ title: "{{content}}", value: "<hr />" }]);
    expect(parent.children).toBeUndefined();
  });

  it("builds nested blocks and reports missing and whitespace-only content", () => {
    const result = compose(root("{{content}}"), {
      blocks: [
        {
          elementKey: "row",
          slots: {
            left: { elementKey: "card", fills: { title: "News", body: "  " } },
            right: { elementKey: "divider" },
          },
        },
        { elementKey: "row", slots: { left: { elementKey: "card" } } },
      ],
    });

    expect(result.unfilled).toEqual([
      "blocks[0] {{left}} → {{body}}",
      "blocks[1] {{left}} → {{title}}",
      "blocks[1] {{left}} → {{body}}",
      "blocks[1] {{right}}",
    ]);
    expect(result.parent.children![0].children![0]).toMatchObject({
      title: "{{left}}",
      value: "<p>{{title}} {{body}}</p>",
      children: [
        { title: "{{title}}", value: "News" },
        { title: "{{body}}", value: "  " },
      ],
    });
  });

  it("reports fills and slots given to an element without placeholders", () => {
    const result = composeBlocks(root("{{content}}"), library, {
      blocks: [
        {
          elementKey: "divider",
          fills: { title: "Hello" },
          slots: { item: { elementKey: "divider" } },
        },
      ],
    });

    expect(result).toEqual({
      ok: false,
      errors: [
        'blocks[0].fills: {{title}} is not a placeholder of element "Divider" (key divider). Its placeholders: none',
        'blocks[0].slots: {{item}} is not a placeholder of element "Divider" (key divider). Its placeholders: none',
      ],
    });
  });

  it("names empty libraries and missing insertion points together", () => {
    expect(
      composeBlocks(root("<main></main>"), [], {
        blocks: [{ elementKey: "card" }],
        after: "content",
      }),
    ).toEqual({
      ok: false,
      errors: [
        'blocks[0]: element "card" not found. Library keys: none',
        'Node "root" (key root) has no {{content}} placeholder. Its placeholders: none',
      ],
    });
  });

  it("replaces children at their first position in the HTML and removes repeated slots", () => {
    const parent = root("<header>{{second}}</header><main>{{first}}{{first}}</main>{{other}}", [
      child("a", "{{first}}"),
      child("b", "{{second}}"),
      child("c", "{{detached}}"),
    ]);
    const before = structuredClone(parent);
    const result = compose(parent, {
      replace: true,
      blocks: [{ elementKey: "divider" }, { elementKey: "divider" }],
    });

    expect(result.parent.value).toBe(
      "<header>\n{{block1}}\n{{block2}}</header><main></main>{{other}}",
    );
    expect(result.removedCount).toBe(3);
    expect(result.parent.children!.map((node) => node.title)).toEqual(["{{block1}}", "{{block2}}"]);
    expect(parent).toEqual(before);
  });

  it("falls back to the last placeholder when no replaced child is present in the HTML", () => {
    const result = compose(root("<main>{{content}}</main>", [child("a", "{{detached}}")]), {
      replace: true,
      blocks: [{ elementKey: "divider" }],
    });

    expect(result.removedCount).toBe(1);
    expect(result.parent.value).toBe("<main>{{content}}</main>");
    expect(result.parent.children).toMatchObject([{ title: "{{content}}", value: "<hr />" }]);
  });

  it("rejects combining replacement with an insertion point without changing the parent", () => {
    const parent = root("{{content}}", [child("a", "{{content}}")]);
    const before = structuredClone(parent);

    expect(
      composeBlocks(parent, library, {
        replace: true,
        after: "content",
        blocks: [{ elementKey: "divider" }],
      }),
    ).toEqual({ ok: false, errors: ["Pass either `after` or `replace`, not both"] });
    expect(parent).toEqual(before);
  });

  it("leaves invalid replacements unchanged", () => {
    const parent = root("{{content}}", [child("a", "{{content}}")]);
    const before = structuredClone(parent);
    const result = composeBlocks(parent, library, {
      replace: true,
      blocks: [{ elementKey: "row", slots: { left: { elementKey: "missing" } } }],
    });

    expect(result).toEqual({
      ok: false,
      errors: [
        'blocks[0].slots["{{left}}"]: element "missing" not found. Library keys: divider, card, row',
      ],
    });
    expect(parent).toEqual(before);
  });
});

describe("replaceNode", () => {
  it("replaces a nested node without changing the original tree", () => {
    const original = child("target", "{{target}}");
    const sibling = child("sibling", "{{sibling}}");
    const topLeaf = child("leaf", "{{leaf}}");
    const tree = [child("branch", "{{branch}}", [original, sibling]), topLeaf];
    const before = structuredClone(tree);
    const replacement = { ...original, value: "<p>Updated</p>" };

    const result = replaceNode(tree, replacement);

    expect(result[0].children![0]).toBe(replacement);
    expect(result[0].children![1]).toBe(sibling);
    expect(result[1]).toBe(topLeaf);
    expect(tree).toEqual(before);
  });

  it("replaces a top-level node and preserves an empty or nonmatching tree structure", () => {
    const replacement = child("target", "{{target}}", [child("old", "{{old}}")]);
    const updated = { ...replacement, children: [] };
    const leaf = child("leaf", "{{leaf}}");

    expect(replaceNode([replacement], updated)[0]).toBe(updated);
    expect(replaceNode([leaf], updated)).toEqual([leaf]);
    expect(replaceNode([], updated)).toEqual([]);
  });
});
