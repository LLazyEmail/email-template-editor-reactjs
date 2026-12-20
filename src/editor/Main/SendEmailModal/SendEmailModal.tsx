"use client";

import { Alert, Button, Form, Input, Modal, Select, notification } from "antd";
import { useRouter } from "next/navigation";
import React from "react";
import type { SendEmail } from "../../../api/main.types";
import { useSendEmail } from "../../../queries/sentEmails";
import { notifyError } from "../notifyError";

/** Limits of POST /templates/:templateId/send (SendEmailBody). */
export const MAX_RECIPIENTS = 50;
export const SUBJECT_MAX_LENGTH = 300;

// A sanity check while typing; the backend validates the addresses again.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SENT_NOTIFICATION_KEY = "email-sent";

async function validateRecipients(_: unknown, value: string[] | undefined) {
  const to = value ?? [];
  if (to.length === 0) throw new Error("Add at least one recipient");
  if (to.length > MAX_RECIPIENTS) throw new Error(`At most ${MAX_RECIPIENTS} recipients`);
  const invalid = to.filter((address) => !EMAIL.test(address));
  if (invalid.length > 0) throw new Error(`Not an email address: ${invalid.join(", ")}`);
}

interface SendEmailModalProps {
  open: boolean;
  templateId: string;
  /** Prefilled subject, usually the template's name. */
  defaultSubject?: string;
  onClose: () => void;
}

/**
 * Sends the template to a list of addresses. Delivery is not configured yet: the backend
 * renders the template and records it in the sent-emails log, which the success message links to.
 */
const SendEmailModal = ({ open, templateId, defaultSubject, onClose }: SendEmailModalProps) => {
  const router = useRouter();
  // Marks the sent-emails log stale, so /sent shows the new entry.
  const sendMutation = useSendEmail(templateId);

  const openSentEmails = () => {
    notification.destroy(SENT_NOTIFICATION_KEY);
    router.push("/sent");
  };

  const onFinish = ({ to, subject }: SendEmail) => {
    sendMutation
      .mutateAsync({ to, subject: subject.trim() })
      .then(() => {
        notification.success({
          key: SENT_NOTIFICATION_KEY,
          title: "Logged in Sent emails",
          description: "Delivery is not configured yet, so the email was not delivered.",
          actions: (
            <Button type="link" size="small" onClick={openSentEmails}>
              Open Sent emails
            </Button>
          ),
        });
        onClose();
      })
      .catch(notifyError("Could not send the email"));
  };

  return (
    <Modal
      open={open}
      title="Send email"
      okText="Send"
      onCancel={onClose}
      okButtonProps={{ htmlType: "submit", loading: sendMutation.isPending }}
      destroyOnHidden
      modalRender={(dom) => (
        <Form
          layout="vertical"
          name="send-email"
          initialValues={{ to: [], subject: defaultSubject }}
          onFinish={onFinish}
        >
          {dom}
        </Form>
      )}
    >
      <Alert
        type="info"
        showIcon
        title="Delivery is not configured yet. Sending records the email in Sent emails without delivering it."
        style={{ marginBlock: 16 }}
      />
      <Form.Item
        name="to"
        label="To"
        extra="Press Enter or type a comma after each address."
        rules={[{ validator: validateRecipients }]}
      >
        <Select
          mode="tags"
          open={false}
          suffix={null}
          tokenSeparators={[",", ";", " "]}
          placeholder="name@example.com"
        />
      </Form.Item>
      <Form.Item
        name="subject"
        label="Subject"
        rules={[
          { required: true, whitespace: true, message: "Enter a subject" },
          { max: SUBJECT_MAX_LENGTH },
        ]}
      >
        <Input maxLength={SUBJECT_MAX_LENGTH} />
      </Form.Item>
    </Modal>
  );
};

export default SendEmailModal;
