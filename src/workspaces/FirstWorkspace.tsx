"use client";

import { Button, Card, Form, Input, Typography } from "antd";
import React from "react";
import { notifyError } from "../editor/Main/notifyError";
import { useCurrentUser, useLogout } from "../queries/auth";
import { useCreateWorkspace } from "../queries/workspaces";
import { signOut } from "../auth/signOut";
import { WORKSPACE_NAME_MAX_LENGTH } from "./limits";
import "../auth/AuthCard.css";

/** For a user without any workspace: create one, or wait to be added to someone else's. */
const FirstWorkspace = ({ onCreated }: { onCreated: (workspaceId: string) => void }) => {
  const createMutation = useCreateWorkspace();
  const logoutMutation = useLogout();
  const email = useCurrentUser().data?.email;

  const onFinish = ({ name }: { name: string }) => {
    createMutation
      .mutateAsync(name.trim())
      .then(({ id }) => onCreated(id))
      .catch(notifyError("Could not create the workspace"));
  };

  return (
    <main className="auth-page">
      <Card className="auth-card">
        <Typography.Title level={3}>Create your first workspace</Typography.Title>
        <Typography.Paragraph type="secondary">
          A workspace holds templates and the people who work on them. To join an existing one, ask
          its admin to add {email ?? "your email address"}, then reload this page.
        </Typography.Paragraph>
        <Form name="first-workspace" layout="vertical" requiredMark={false} onFinish={onFinish}>
          <Form.Item
            name="name"
            label="Workspace name"
            rules={[{ required: true, whitespace: true, message: "Enter a name" }]}
          >
            <Input autoFocus maxLength={WORKSPACE_NAME_MAX_LENGTH} />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={createMutation.isPending}>
            Create workspace
          </Button>
        </Form>
        <Button
          type="link"
          block
          loading={logoutMutation.isPending}
          onClick={() => signOut(logoutMutation.mutateAsync)}
        >
          Sign out
        </Button>
      </Card>
    </main>
  );
};

export default FirstWorkspace;
