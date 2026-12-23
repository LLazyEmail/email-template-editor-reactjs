"use client";

import { Form, Input, Modal } from "antd";
import React, { useState } from "react";

export const TEMPLATE_NAME_MAX_LENGTH = 200;

interface TemplateNameModalProps {
  open: boolean;
  /** e.g. "New template" or "Rename template". */
  title: string;
  okText: string;
  /** The longest name the backend accepts. */
  maxLength?: number;
  /** Prefilled name (renaming). */
  initialName?: string;
  /**
   * Saves the name. The modal shows a spinner until the promise settles; the caller closes it
   * on success and reports errors itself (the modal stays open so the name can be fixed).
   */
  onSubmit: (name: string) => Promise<unknown>;
  onCancel: () => void;
}

/** Asks for a name: used to create and to rename templates and workspaces. */
const TemplateNameModal = ({
  open,
  title,
  okText,
  initialName,
  maxLength = TEMPLATE_NAME_MAX_LENGTH,
  onSubmit,
  onCancel,
}: TemplateNameModalProps) => {
  const [submitting, setSubmitting] = useState(false);

  const onFinish = ({ name }: { name: string }) => {
    setSubmitting(true);
    onSubmit(name.trim()).finally(() => setSubmitting(false));
  };

  return (
    <Modal
      open={open}
      title={title}
      okText={okText}
      onCancel={onCancel}
      okButtonProps={{ htmlType: "submit", loading: submitting }}
      destroyOnHidden
      modalRender={(dom) => (
        <Form
          layout="vertical"
          name="template-name"
          initialValues={{ name: initialName }}
          onFinish={onFinish}
        >
          {dom}
        </Form>
      )}
    >
      <Form.Item
        name="name"
        label="Name"
        rules={[{ required: true, whitespace: true, message: "Enter a name" }, { max: maxLength }]}
      >
        <Input autoFocus maxLength={maxLength} />
      </Form.Item>
    </Modal>
  );
};

export default TemplateNameModal;
