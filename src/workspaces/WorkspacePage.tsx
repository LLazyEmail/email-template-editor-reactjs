"use client";

import { DeleteOutlined, EditOutlined, LogoutOutlined, UserAddOutlined } from "@ant-design/icons";
import { Button, Flex, Form, Input, Popconfirm, Space, Table, Tag, Typography } from "antd";
import type { TableProps } from "antd";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import type { WorkspaceMember } from "../api/main.types";
import { notifyError, useErrorNotification } from "../editor/Main/notifyError";
import { useCurrentUser } from "../queries/auth";
import {
  useAddMember,
  useDeleteWorkspace,
  useLeaveWorkspace,
  useMembers,
  useRemoveMember,
  useRenameWorkspace,
} from "../queries/workspaces";
import TemplateNameModal from "../templates/TemplateNameModal";
import DeleteWorkspaceModal from "./DeleteWorkspaceModal";
import { useCurrentWorkspace } from "./WorkspaceContext";
import { WORKSPACE_NAME_MAX_LENGTH } from "./limits";
import "./WorkspacePage.css";

/** The current workspace's members. The admin also manages them and the workspace itself. */
const WorkspacePage = () => {
  const router = useRouter();
  const { current } = useCurrentWorkspace();
  const user = useCurrentUser().data;
  const membersQuery = useMembers(current.id);
  const addMutation = useAddMember(current.id);
  const removeMutation = useRemoveMember(current.id);
  const renameMutation = useRenameWorkspace(current.id);
  const deleteMutation = useDeleteWorkspace(current.id);
  const leaveMutation = useLeaveWorkspace(current.id);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addForm] = Form.useForm<{ email: string }>();
  useErrorNotification(membersQuery.error, "Could not load the members");

  const isAdmin = current.role === "admin";

  const onAdd = ({ email }: { email: string }) =>
    addMutation
      .mutateAsync(email.trim())
      .then(() => addForm.resetFields())
      .catch(notifyError("Could not add the member"));

  const onRename = (name: string) =>
    renameMutation
      .mutateAsync(name)
      .then(() => setRenaming(false))
      .catch(notifyError("Could not rename the workspace"));

  const onDelete = () =>
    deleteMutation
      .mutateAsync()
      .then(() => {
        setDeleting(false);
        router.push("/templates");
      })
      .catch(notifyError("Could not delete the workspace"));

  const onLeave = () =>
    leaveMutation
      .mutateAsync(user!.id)
      .then(() => router.push("/templates"))
      .catch(notifyError("Could not leave the workspace"));

  const columns: TableProps<WorkspaceMember>["columns"] = [
    {
      title: "Name",
      dataIndex: "name",
      render: (name: string, member) => (
        <Space size={8}>
          {name}
          {member.userId === user?.id ? (
            <Typography.Text type="secondary">(you)</Typography.Text>
          ) : null}
        </Space>
      ),
    },
    { title: "Email", dataIndex: "email" },
    {
      title: "Role",
      dataIndex: "role",
      width: 120,
      render: (role: WorkspaceMember["role"]) => (
        <Tag color={role === "admin" ? "blue" : undefined}>
          {role === "admin" ? "Admin" : "Member"}
        </Tag>
      ),
    },
    ...(isAdmin
      ? [
          {
            title: "Actions",
            key: "actions",
            align: "end" as const,
            width: 130,
            render: (_: unknown, member: WorkspaceMember) =>
              member.role === "admin" ? null : (
                <Popconfirm
                  title={`Remove ${member.name}?`}
                  description="They lose access to the workspace's templates at once."
                  okText="Remove"
                  okButtonProps={{ danger: true }}
                  onConfirm={() =>
                    removeMutation
                      .mutateAsync(member.userId)
                      .catch(notifyError("Could not remove the member"))
                  }
                >
                  <Button
                    type="link"
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Remove ${member.name}`}
                  >
                    Remove
                  </Button>
                </Popconfirm>
              ),
          },
        ]
      : []),
  ];

  return (
    <main className="page">
      <Flex className="page-header" justify="space-between" align="center" wrap gap="8px 16px">
        <Typography.Title level={3} className="page-title">
          {current.name}
        </Typography.Title>
        {isAdmin ? (
          <Space wrap>
            <Button icon={<EditOutlined />} onClick={() => setRenaming(true)}>
              Rename
            </Button>
            <Button danger icon={<DeleteOutlined />} onClick={() => setDeleting(true)}>
              Delete workspace
            </Button>
          </Space>
        ) : (
          <Popconfirm
            title={`Leave "${current.name}"?`}
            description="To come back, you need the admin to add you again."
            okText="Leave"
            okButtonProps={{ danger: true }}
            onConfirm={onLeave}
          >
            <Button danger icon={<LogoutOutlined />}>
              Leave workspace
            </Button>
          </Popconfirm>
        )}
      </Flex>

      {isAdmin ? (
        <Form form={addForm} name="add-member" layout="vertical" onFinish={onAdd}>
          <Form.Item
            label="Add a member by email"
            htmlFor="add-member_email"
            extra="The person needs an account first. Members can create, edit, delete and send templates."
          >
            <Flex gap={8} align="start">
              <Form.Item
                name="email"
                className="workspace-add-email"
                rules={[{ required: true, type: "email", message: "Enter a valid email address" }]}
                validateTrigger="onSubmit"
              >
                <Input type="email" placeholder="name@example.com" autoComplete="off" />
              </Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                icon={<UserAddOutlined />}
                loading={addMutation.isPending}
              >
                Add member
              </Button>
            </Flex>
          </Form.Item>
        </Form>
      ) : null}

      <Table
        rowKey="userId"
        columns={columns}
        dataSource={membersQuery.data ?? []}
        loading={membersQuery.isPending}
        pagination={{ hideOnSinglePage: true, pageSize: 50 }}
        // Narrow screens scroll the table, not the page.
        scroll={{ x: 640 }}
      />

      <TemplateNameModal
        open={renaming}
        title="Rename workspace"
        okText="Rename"
        initialName={current.name}
        maxLength={WORKSPACE_NAME_MAX_LENGTH}
        onSubmit={onRename}
        onCancel={() => setRenaming(false)}
      />
      <DeleteWorkspaceModal
        open={deleting}
        name={current.name}
        onDelete={onDelete}
        onCancel={() => setDeleting(false)}
      />
    </main>
  );
};

export default WorkspacePage;
