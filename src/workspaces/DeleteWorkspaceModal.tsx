"use client";

import { Form, Input, Modal, Typography } from "antd";
import React, { useState } from "react";

interface DeleteWorkspaceModalProps {
  open: boolean;
  name: string;
  /** Deletes the workspace; the caller reports errors. */
  onDelete: () => Promise<unknown>;
  onCancel: () => void;
}

/** Deleting takes all templates and sent emails along, so the user types the name to confirm. */
const DeleteWorkspaceModal = ({ open, name, onDelete, onCancel }: DeleteWorkspaceModalProps) => {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const confirmed = typed.trim() === name;

  const submit = () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    onDelete().finally(() => setDeleting(false));
  };

  return (
    <Modal
      open={open}
      title={`Delete "${name}"?`}
      okText="Delete workspace"
      okButtonProps={{ danger: true, disabled: !confirmed, loading: deleting }}
      onOk={submit}
      onCancel={onCancel}
      afterClose={() => setTyped("")}
      destroyOnHidden
    >
      <Typography.Paragraph>
        All its templates and sent emails are deleted for every member. This cannot be undone.
      </Typography.Paragraph>
      <Form layout="vertical" onFinish={submit}>
        <Form.Item label={`Type "${name}" to confirm`} htmlFor="delete-workspace-name">
          <Input
            id="delete-workspace-name"
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            autoFocus
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default DeleteWorkspaceModal;
