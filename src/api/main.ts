import axios from "axios";
import {
  AddElement,
  AddTreeNode,
  CreateTemplate,
  DeleteTreeNode,
  GenerateResponse,
  SaveTree,
  SendEmail,
  SentEmail,
  SentEmailSummary,
  TemplateSummary,
  UpdateElement,
  UpdateTemplate,
  UpdateTreeNode,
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

const enc = encodeURIComponent;

/** The tree, elements, generate and send of one template live under its URL. */
const templateUrl = (templateId: string) => `${API_URL}/templates/${enc(templateId)}`;

export const listTemplates = () =>
  axios.get<TemplateSummary[]>(`${API_URL}/templates`).then((res) => res.data);

export const createTemplate = (data: CreateTemplate) =>
  axios.post<TemplateSummary>(`${API_URL}/templates`, data).then((res) => res.data);

export const getTemplate = (templateId: string) =>
  axios.get<TemplateSummary>(templateUrl(templateId)).then((res) => res.data);

export const renameTemplate = (templateId: string, data: UpdateTemplate) =>
  axios.patch(templateUrl(templateId), data).then((res) => res.data);

export const deleteTemplate = (templateId: string) =>
  axios.delete(templateUrl(templateId)).then((res) => res.data);

export const generate = (templateId: string) =>
  axios.post<GenerateResponse>(`${templateUrl(templateId)}/generate`).then((res) => res.data.url);

export const getTree = (templateId: string) =>
  axios.get<TreeNodeData[]>(`${templateUrl(templateId)}/tree`).then((res) => res.data);

export const saveTree = (templateId: string, data: SaveTree) =>
  axios.put(`${templateUrl(templateId)}/tree`, data).then((res) => res.data);

export const updateTreeNode = (templateId: string, { key, ...patch }: UpdateTreeNode) =>
  axios.patch(`${templateUrl(templateId)}/tree/nodes/${enc(key)}`, patch).then((res) => res.data);

export const addTreeNode = (templateId: string, data: AddTreeNode) =>
  axios.post<TreeNodeData>(`${templateUrl(templateId)}/tree/nodes`, data).then((res) => res.data);

export const deleteTreeNode = (templateId: string, { key }: DeleteTreeNode) =>
  axios.delete(`${templateUrl(templateId)}/tree/nodes/${enc(key)}`).then((res) => res.data);

export const getAllElements = (templateId: string) =>
  axios.get<Element[]>(`${templateUrl(templateId)}/elements`).then((res) => res.data);

export const addElement = (templateId: string, data: AddElement) =>
  axios.post<Element>(`${templateUrl(templateId)}/elements`, data).then((res) => res.data);

export const updateElement = (templateId: string, { key, ...patch }: UpdateElement) =>
  axios.patch(`${templateUrl(templateId)}/elements/${enc(key)}`, patch).then((res) => res.data);

export const deleteElement = (templateId: string, { key }: DeleteElement) =>
  axios.delete(`${templateUrl(templateId)}/elements/${enc(key)}`).then((res) => res.data);

/** Renders the template and records it in the sent-emails log. Nothing is delivered yet. */
export const sendEmail = (templateId: string, data: SendEmail) =>
  axios.post<SentEmailSummary>(`${templateUrl(templateId)}/send`, data).then((res) => res.data);

/** Newest first, without the HTML. */
export const listSentEmails = () =>
  axios.get<SentEmailSummary[]>(`${API_URL}/sent-emails`).then((res) => res.data);

export const getSentEmail = (id: string) =>
  axios.get<SentEmail>(`${API_URL}/sent-emails/${enc(id)}`).then((res) => res.data);
