import { TemplateTree } from "../../../../types";
import { AddElementFormValues } from "../TemplateTree.types";

export interface AddElementFormProps {
  /** The template whose element library the picker lists. */
  templateId: string;
  onSubmit: (values: AddElementFormValues) => void;
  onCancel: () => void;
  data: TemplateTree;
}
