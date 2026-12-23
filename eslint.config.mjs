import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

// Architecture rules from AGENTS.md, enforced instead of only written down.
const axiosOnlyInApi = {
  name: "axios",
  message: "HTTP calls go through src/api/main.ts. Import a function from there instead.",
};

const noUiInLogic = [
  { name: "react", message: "src/ai and src/api stay free of React." },
  { name: "react-dom", message: "src/ai and src/api stay free of React." },
  { name: "antd", message: "src/ai and src/api stay free of UI code." },
];

const noApiClientInUi = {
  group: ["**/api/main", "@/api/main"],
  message:
    "Components load and change data through the hooks in src/queries (cache + invalidation), not src/api/main.",
};

const noEditorUiInLogic = {
  group: ["**/editor/Main/*", "!**/editor/Main/TemplateTree", "**/editor/Main/*/*.tsx"],
  message:
    "src/ai and src/api must not depend on editor UI. Shared logic (like TemplateTree/nodeBuilders) is fine.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      "no-restricted-imports": ["error", { paths: [axiosOnlyInApi] }],
      // Debug logging must not ship. console.warn/error stay allowed for surfacing real failures.
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["src/api/**"],
    rules: {
      "no-restricted-imports": ["error", { paths: noUiInLogic, patterns: [noEditorUiInLogic] }],
    },
  },
  {
    // Data hooks: React is fine, UI is not.
    files: ["src/queries/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            axiosOnlyInApi,
            { name: "antd", message: "src/queries holds data hooks only; UI stays in components." },
          ],
          patterns: [noEditorUiInLogic],
        },
      ],
    },
  },
  {
    files: [
      "src/auth/**",
      "src/editor/**",
      "src/sent/**",
      "src/shell/**",
      "src/templates/**",
      "src/workspaces/**",
    ],
    // Tests import src/api/main to mock it.
    ignores: ["**/*.test.*"],
    rules: {
      "no-restricted-imports": ["error", { paths: [axiosOnlyInApi], patterns: [noApiClientInUi] }],
    },
  },
  {
    files: ["src/ai/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: [axiosOnlyInApi, ...noUiInLogic], patterns: [noEditorUiInLogic] },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
    "next-env.d.ts",
  ]),
]);
