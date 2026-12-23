// API types come from the backend's contract (src/api/openapi.json), not from hand-written copies.
// After the backend changes: `npm run api:sync`.
import type { components } from "./openapi.types";

type Schemas = components["schemas"];

export type GenerateResponse = Schemas["GenerateResponse"];

/** The backend's error body: `{ error: { code, message, details?, requestId? } }`. */
export type ApiError = Schemas["ErrorResponse"];

/** A template tree node as stored by the backend. */
export type TreeNodeData = Schemas["TreeNode"];

/** PUT /tree replaces the whole tree in one atomic write. */
export type SaveTree = Schemas["SaveTreeBody"];

export type UpdateTreeNode = { key: string } & Schemas["UpdateNodeBody"];

export type AddTreeNode = Schemas["AddNodeBody"];

export type DeleteTreeNode = { key: string };

export type Element = Schemas["Element"];

export type AddElement = Schemas["CreateElementBody"];

export type UpdateElement = { key: string } & Schemas["UpdateElementBody"];

export type DeleteElement = { key: string };

/** A template without its tree and elements, as listed on the templates page. */
export type TemplateSummary = Schemas["TemplateSummary"];

export type CreateTemplate = Schemas["CreateTemplateBody"];

export type UpdateTemplate = Schemas["UpdateTemplateBody"];

/** POST /templates/:templateId/send: recipients (1–50 addresses) and the subject. */
export type SendEmail = Schemas["SendEmailBody"];

/** A sent-emails log entry without the HTML. Status is "logged": delivery is not configured yet. */
export type SentEmailSummary = Schemas["SentEmailSummary"];

/** A log entry with the HTML snapshot that was rendered when it was sent. */
export type SentEmail = Schemas["SentEmail"];

/** The signed-in user. */
export type User = Schemas["User"];

export type Register = Schemas["RegisterBody"];

export type Login = Schemas["LoginBody"];

/** A workspace with the signed-in user's role in it ("admin" or "member"). */
export type Workspace = Schemas["Workspace"];

export type CreateWorkspace = Schemas["CreateWorkspaceBody"];

export type UpdateWorkspace = Schemas["UpdateWorkspaceBody"];

export type WorkspaceMember = Schemas["WorkspaceMember"];

export type AddMember = Schemas["AddMemberBody"];
