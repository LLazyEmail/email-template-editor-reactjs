"use client";

import { FileDoneOutlined } from "@ant-design/icons";
import {
  Button,
  Descriptions,
  Drawer,
  Flex,
  Skeleton,
  Table,
  Tag,
  Tooltip,
  Typography,
} from "antd";
import type { TableProps } from "antd";
import React, { useMemo, useState } from "react";
import type { SentEmailSummary } from "../api/main.types";
import EmailFrame from "../editor/Main/Preview/EmailFrame";
import { useErrorNotification } from "../editor/Main/notifyError";
import { useSentEmail, useSentEmails } from "../queries/sentEmails";
import { useCurrentWorkspace } from "../workspaces/WorkspaceContext";
import "./SentEmailsPage.css";

const formatDate = (iso: string) => new Date(iso).toLocaleString();

/** Recipients shown in a row before the rest collapse into "+N". */
const VISIBLE_RECIPIENTS = 3;

const Recipients = ({ to, all = false }: { to: string[]; all?: boolean }) => {
  const shown = all ? to : to.slice(0, VISIBLE_RECIPIENTS);
  return (
    <Flex wrap gap={4} className="sent-recipients">
      {shown.map((address) => (
        <Tag key={address} className="sent-recipient">
          {address}
        </Tag>
      ))}
      {shown.length < to.length ? (
        <Tooltip title={to.slice(VISIBLE_RECIPIENTS).join(", ")}>
          <Tag tabIndex={0}>+{to.length - VISIBLE_RECIPIENTS}</Tag>
        </Tooltip>
      ) : null}
    </Flex>
  );
};

/** Delivery is not configured yet, so every entry is "logged": recorded here, not delivered. */
const StatusTag = ({ status }: { status: SentEmailSummary["status"] }) => (
  <Tooltip title="Recorded in this log. Delivery is not configured yet, so it was not delivered.">
    {/* Focusable, so the explanation is also available from the keyboard. */}
    <Tag color="processing" icon={<FileDoneOutlined />} tabIndex={0} className="sent-status">
      {status === "logged" ? "Logged" : status}
    </Tag>
  </Tooltip>
);

/** The current workspace's log of sent emails, newest first; a row opens the email as it was sent. */
const SentEmailsPage = () => {
  const { current } = useCurrentWorkspace();
  const emailsQuery = useSentEmails(current.id);
  /** The email the drawer shows. Its query is keyed by id, so a slower answer for an earlier click never shows. */
  const [openId, setOpenId] = useState<string | null>(null);
  const openedQuery = useSentEmail(openId);
  useErrorNotification(emailsQuery.error, "Could not load the sent emails");
  useErrorNotification(openedQuery.error, "Could not open the email");

  const emails = useMemo(() => emailsQuery.data ?? [], [emailsQuery.data]);
  const loading = emailsQuery.isPending;
  const opened = openedQuery.data;
  // An email that could not be loaded closes the drawer; the notification says why.
  const drawerOpen = openId !== null && !openedQuery.isError;

  const openEmail = (id: string) => {
    // Clicking the email that just failed again asks the backend again.
    if (id === openId && openedQuery.isError) void openedQuery.refetch();
    setOpenId(id);
  };

  const closeEmail = () => {
    setOpenId(null);
  };

  // The template filter offers the names that occur in the log (deleted templates included).
  const templateFilters = useMemo(
    () =>
      [...new Set(emails.map((email) => email.templateName))]
        .sort((a, b) => a.localeCompare(b))
        .map((name) => ({ text: name, value: name })),
    [emails],
  );

  const columns: TableProps<SentEmailSummary>["columns"] = [
    {
      title: "Sent",
      dataIndex: "createdAt",
      width: 190,
      render: (iso: string) => (
        <Typography.Text type="secondary">{formatDate(iso)}</Typography.Text>
      ),
    },
    {
      title: "Template",
      dataIndex: "templateName",
      width: 160,
      filters: templateFilters,
      onFilter: (value, email) => email.templateName === value,
    },
    {
      title: "To",
      dataIndex: "to",
      render: (to: string[]) => <Recipients to={to} />,
    },
    {
      title: "Subject",
      dataIndex: "subject",
      render: (subject: string, email) => (
        <Button
          type="link"
          className="sent-subject"
          onClick={(event) => {
            // The row opens the email too; one request is enough.
            event.stopPropagation();
            openEmail(email.id);
          }}
        >
          {subject}
        </Button>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 120,
      render: (status: SentEmailSummary["status"]) => <StatusTag status={status} />,
    },
  ];

  return (
    <main className="page">
      <Flex className="page-header" vertical gap={4}>
        <Typography.Title level={3} className="page-title">
          Sent emails
        </Typography.Title>
        <Typography.Text type="secondary">
          Delivery is not configured yet: sending logs the email here without delivering it.
        </Typography.Text>
      </Flex>

      <Table
        rowKey="id"
        columns={columns}
        dataSource={emails}
        loading={loading}
        rowClassName="sent-row"
        // Narrow screens scroll the table, not the page.
        scroll={{ x: 880 }}
        pagination={{ hideOnSinglePage: true }}
        onRow={(email) => ({ onClick: () => openEmail(email.id) })}
        locale={{ emptyText: loading ? " " : "No emails sent yet" }}
      />

      <Drawer
        open={drawerOpen}
        onClose={closeEmail}
        size="large"
        title={opened?.subject ?? "Sent email"}
        rootClassName="sent-drawer"
        destroyOnHidden
      >
        {opened ? (
          <Flex vertical gap={16} className="sent-email">
            <Descriptions
              column={1}
              size="small"
              styles={{ label: { width: 88 } }}
              items={[
                { key: "to", label: "To", children: <Recipients to={opened.to} all /> },
                { key: "template", label: "Template", children: opened.templateName },
                { key: "sent", label: "Sent", children: formatDate(opened.createdAt) },
                { key: "status", label: "Status", children: <StatusTag status={opened.status} /> },
              ]}
            />
            <EmailFrame className="sent-email-frame" title="Sent email" html={opened.html} />
          </Flex>
        ) : (
          <Skeleton active />
        )}
      </Drawer>
    </main>
  );
};

export default SentEmailsPage;
