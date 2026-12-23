"use client";

import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Empty, Flex, Popconfirm, Space, Table, Typography } from "antd";
import type { TableProps } from "antd";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useState } from "react";
import type { TemplateSummary } from "../api/main.types";
import { notifyError, useErrorNotification } from "../editor/Main/notifyError";
import {
  useCreateTemplate,
  useDeleteTemplate,
  useRenameTemplate,
  useTemplates,
} from "../queries/templates";
import { useCurrentWorkspace } from "../workspaces/WorkspaceContext";
import TemplateNameModal from "./TemplateNameModal";

export const templatePath = (id: string) => `/templates/${encodeURIComponent(id)}`;

const formatDate = (iso: string) => new Date(iso).toLocaleString();

/** The current workspace's templates: open one in the editor, create, rename or delete. */
const TemplatesPage = () => {
  const router = useRouter();
  const { current } = useCurrentWorkspace();
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<TemplateSummary | null>(null);
  const templatesQuery = useTemplates(current.id);
  const createMutation = useCreateTemplate(current.id);
  const renameMutation = useRenameTemplate();
  const deleteMutation = useDeleteTemplate();
  useErrorNotification(templatesQuery.error, "Could not load the templates");

  const templates = templatesQuery.data ?? [];
  const loading = templatesQuery.isPending;

  const onCreate = (name: string) =>
    createMutation
      .mutateAsync(name)
      .then((created) => {
        setCreating(false);
        router.push(templatePath(created.id));
      })
      .catch(notifyError("Could not create the template"));

  // The list reloads (the mutation invalidates it) before the dialog closes.
  const onRename = (name: string) =>
    renameMutation
      .mutateAsync({ templateId: renaming!.id, name })
      .then(() => setRenaming(null))
      .catch(notifyError("Could not rename the template"));

  const onDelete = (template: TemplateSummary) =>
    deleteMutation.mutateAsync(template.id).catch(notifyError("Could not delete the template"));

  const columns: TableProps<TemplateSummary>["columns"] = [
    {
      title: "Name",
      dataIndex: "name",
      render: (name: string, template) => <Link href={templatePath(template.id)}>{name}</Link>,
    },
    {
      title: "Last changed",
      dataIndex: "updatedAt",
      width: 210,
      render: (iso: string) => (
        <Typography.Text type="secondary">{formatDate(iso)}</Typography.Text>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      align: "end",
      width: 170,
      render: (_, template) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={<EditOutlined />}
            aria-label={`Rename ${template.name}`}
            onClick={() => setRenaming(template)}
          >
            Rename
          </Button>
          <Popconfirm
            title={`Delete "${template.name}"?`}
            description="Its tree and elements are deleted. Sent emails stay in the log."
            okText="Delete"
            okButtonProps={{ danger: true }}
            onConfirm={() => onDelete(template)}
          >
            <Button
              type="link"
              size="small"
              danger
              icon={<DeleteOutlined />}
              aria-label={`Delete ${template.name}`}
            >
              Delete
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <main className="page">
      <Flex className="page-header" justify="space-between" align="center" wrap gap="8px 16px">
        <Typography.Title level={3} className="page-title">
          Templates
        </Typography.Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setCreating(true)}>
          New template
        </Button>
      </Flex>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={templates}
        loading={loading}
        pagination={false}
        // Narrow screens scroll the table, not the page.
        scroll={{ x: 640 }}
        locale={{
          emptyText: loading ? (
            " "
          ) : (
            <Empty description="No templates yet">
              <Button type="primary" onClick={() => setCreating(true)}>
                Create a template
              </Button>
            </Empty>
          ),
        }}
      />

      <TemplateNameModal
        open={creating}
        title="New template"
        okText="Create"
        onSubmit={onCreate}
        onCancel={() => setCreating(false)}
      />
      <TemplateNameModal
        open={renaming !== null}
        title="Rename template"
        okText="Save"
        initialName={renaming?.name}
        onSubmit={onRename}
        onCancel={() => setRenaming(null)}
      />
    </main>
  );
};

export default TemplatesPage;
