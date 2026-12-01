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
import React, { useEffect, useMemo, useRef, useState } from "react";
import { getSentEmail, listSentEmails } from "../api/main";
import type { SentEmail, SentEmailSummary } from "../api/main.types";
import EmailFrame from "../editor/Main/Preview/EmailFrame";
import { notifyError } from "../editor/Main/notifyError";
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

/** The log of sent emails, newest first; a row opens the email as it was sent. */
const SentEmailsPage = () => {
  const [emails, setEmails] = useState<SentEmailSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [opened, setOpened] = useState<SentEmail | null>(null);
  /** The email the drawer waits for; a slower answer for an earlier click is dropped. */
  const requestedId = useRef<string | null>(null);

  useEffect(() => {
    listSentEmails()
      .then(setEmails)
      .catch(notifyError("Could not load the sent emails"))
      .finally(() => setLoading(false));
  }, []);

  const openEmail = (id: string) => {
    requestedId.current = id;
    setOpenId(id);
    setOpened(null);
    getSentEmail(id)
      .then((email) => {
        if (requestedId.current === id) setOpened(email);
      })
      .catch((error: unknown) => {
        if (requestedId.current !== id) return;
        setOpenId(null);
        notifyError("Could not open the email")(error);
      });
  };

  const closeEmail = () => {
    requestedId.current = null;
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
        open={openId !== null}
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
