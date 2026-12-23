import axios from "axios";
import {
  AddElement,
  AddMember,
  AddTreeNode,
  CreateTemplate,
  CreateWorkspace,
  DeleteTreeNode,
  GenerateResponse,
  Login,
  Register,
  SaveTree,
  SendEmail,
  SentEmail,
  SentEmailSummary,
  TemplateSummary,
  UpdateElement,
  UpdateTemplate,
  UpdateTreeNode,
  UpdateWorkspace,
  User,
  Workspace,
  WorkspaceMember,
  DeleteElement,
  Element,
  TreeNodeData,
} from "./main.types";
import { resolveApiUrl } from "./apiUrl";

export const API_URL = resolveApiUrl({
  location: typeof window === "undefined" ? undefined : window.location,
  nodeEnv: process.env.NODE_ENV,
  envUrl: process.env.NEXT_PUBLIC_API_URL,
});

/** Sends the session cookie along: the API has its own origin, so browsers leave it out by default. */
const http = axios.create({ withCredentials: true });

const enc = encodeURIComponent;

/** The tree, elements, generate and send of one template live under its URL. */
const templateUrl = (templateId: string) => `${API_URL}/templates/${enc(templateId)}`;

const workspaceUrl = (workspaceId: string) => `${API_URL}/workspaces/${enc(workspaceId)}`;

/** Creates an account and signs in. */
export const register = (data: Register) =>
  http.post<User>(`${API_URL}/auth/register`, data).then((res) => res.data);

export const login = (data: Login) =>
  http.post<User>(`${API_URL}/auth/login`, data).then((res) => res.data);

export const logout = () => http.post(`${API_URL}/auth/logout`).then(() => undefined);

/** The signed-in user; fails with 401 without a session. */
export const getCurrentUser = () => http.get<User>(`${API_URL}/auth/me`).then((res) => res.data);

/** The user's workspaces, with their role in each. */
export const listWorkspaces = () =>
  http.get<Workspace[]>(`${API_URL}/workspaces`).then((res) => res.data);

export const createWorkspace = (data: CreateWorkspace) =>
  http.post<Workspace>(`${API_URL}/workspaces`, data).then((res) => res.data);

export const renameWorkspace = (workspaceId: string, data: UpdateWorkspace) =>
  http.patch(workspaceUrl(workspaceId), data).then((res) => res.data);

/** Also deletes the workspace's templates and sent emails. */
export const deleteWorkspace = (workspaceId: string) =>
  http.delete(workspaceUrl(workspaceId)).then((res) => res.data);

export const listMembers = (workspaceId: string) =>
  http.get<WorkspaceMember[]>(`${workspaceUrl(workspaceId)}/members`).then((res) => res.data);

export const addMember = (workspaceId: string, data: AddMember) =>
  http.post<WorkspaceMember>(`${workspaceUrl(workspaceId)}/members`, data).then((res) => res.data);

/** Removes someone else (admin), or leaves the workspace (the user's own id). */
export const removeMember = (workspaceId: string, userId: string) =>
  http.delete(`${workspaceUrl(workspaceId)}/members/${enc(userId)}`).then((res) => res.data);

export const listTemplates = (workspaceId: string) =>
  http.get<TemplateSummary[]>(`${workspaceUrl(workspaceId)}/templates`).then((res) => res.data);

export const createTemplate = (workspaceId: string, data: CreateTemplate) =>
  http
    .post<TemplateSummary>(`${workspaceUrl(workspaceId)}/templates`, data)
    .then((res) => res.data);

export const getTemplate = (templateId: string) =>
  http.get<TemplateSummary>(templateUrl(templateId)).then((res) => res.data);

export const renameTemplate = (templateId: string, data: UpdateTemplate) =>
  http.patch(templateUrl(templateId), data).then((res) => res.data);

export const deleteTemplate = (templateId: string) =>
  http.delete(templateUrl(templateId)).then((res) => res.data);

export const generate = (templateId: string) =>
  http.post<GenerateResponse>(`${templateUrl(templateId)}/generate`).then((res) => res.data.url);

export const getTree = (templateId: string) =>
  http.get<TreeNodeData[]>(`${templateUrl(templateId)}/tree`).then((res) => res.data);

export const saveTree = (templateId: string, data: SaveTree) =>
  http.put(`${templateUrl(templateId)}/tree`, data).then((res) => res.data);

export const updateTreeNode = (templateId: string, { key, ...patch }: UpdateTreeNode) =>
  http.patch(`${templateUrl(templateId)}/tree/nodes/${enc(key)}`, patch).then((res) => res.data);

export const addTreeNode = (templateId: string, data: AddTreeNode) =>
  http.post<TreeNodeData>(`${templateUrl(templateId)}/tree/nodes`, data).then((res) => res.data);

export const deleteTreeNode = (templateId: string, { key }: DeleteTreeNode) =>
  http.delete(`${templateUrl(templateId)}/tree/nodes/${enc(key)}`).then((res) => res.data);

export const getAllElements = (templateId: string) =>
  http.get<Element[]>(`${templateUrl(templateId)}/elements`).then((res) => res.data);

export const addElement = (templateId: string, data: AddElement) =>
  http.post<Element>(`${templateUrl(templateId)}/elements`, data).then((res) => res.data);

export const updateElement = (templateId: string, { key, ...patch }: UpdateElement) =>
  http.patch(`${templateUrl(templateId)}/elements/${enc(key)}`, patch).then((res) => res.data);

export const deleteElement = (templateId: string, { key }: DeleteElement) =>
  http.delete(`${templateUrl(templateId)}/elements/${enc(key)}`).then((res) => res.data);

/** Renders the template and records it in the sent-emails log. Nothing is delivered yet. */
export const sendEmail = (templateId: string, data: SendEmail) =>
  http.post<SentEmailSummary>(`${templateUrl(templateId)}/send`, data).then((res) => res.data);

/** Newest first, without the HTML. */
export const listSentEmails = (workspaceId: string) =>
  http.get<SentEmailSummary[]>(`${workspaceUrl(workspaceId)}/sent-emails`).then((res) => res.data);

export const getSentEmail = (id: string) =>
  http.get<SentEmail>(`${API_URL}/sent-emails/${enc(id)}`).then((res) => res.data);
