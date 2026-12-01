"use client";

import { ArrowLeftOutlined, SendOutlined } from "@ant-design/icons";
import { Button, Collapse, Modal, Result, Skeleton, Typography, notification } from "antd";
import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveTree, getTemplate, getTree, generate } from "../../api/main";
import { isNotFound } from "../../api/errors";
import { SaveTree, TemplateSummary, TreeNodeData } from "../../api/main.types";
import TemplateTree from "./TemplateTree/TemplateTree";
import AddRootElementForm from "./AddRootElementForm/AddRootElementForm";
import Elements from "./Elements/Elements";
import Preview from "./Preview/Preview";
import SendEmailModal from "./SendEmailModal/SendEmailModal";
import { notifyError } from "./notifyError";
import type { ChangedResource } from "../../ai/tools";
import "./Main.css";

// Loaded after the page so the AI SDK is not part of the initial page bundle.
const ChatPanel = dynamic(() => import("./Chat/ChatPanel"), {
  ssr: false,
  loading: () => <Skeleton active />,
});

interface MainProps {
  /** The template being edited (from the /templates/[id] route). */
  templateId: string;
}

const Main = ({ templateId }: MainProps) => {
  const router = useRouter();
  const [template, setTemplate] = useState<TemplateSummary | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [templateTree, setTemplateTree] = useState<TreeNodeData[]>([]);
  const [isSendOpen, setIsSendOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [generatedTemplateLink, setGeneratedTemplateLink] = useState("");
  const [elementsVersion, setElementsVersion] = useState(0);

  /** A 404 means the template does not exist (any more): the page says so instead of a toast. */
  const handleLoadError = useCallback(
    (title: string) => (error: unknown) => {
      if (isNotFound(error)) setNotFound(true);
      else notifyError(title)(error);
    },
    [],
  );

  useEffect(() => {
    getTemplate(templateId).then(setTemplate).catch(handleLoadError("Could not load the template"));
  }, [templateId, handleLoadError]);

  const getTreeData = useCallback(() => {
    getTree(templateId)
      .then((data) => {
        setTemplateTree(data);
      })
      .catch(handleLoadError("Could not load the template tree"));
  }, [templateId, handleLoadError]);

  useEffect(() => {
    getTreeData();
  }, [getTreeData]);

  const onHandleGenerate = () => {
    generate(templateId)
      .then((link) => {
        notification.success({ title: "Generated successfully" });
        setGeneratedTemplateLink(link);
      })
      .catch(notifyError("Could not generate the template"));
  };

  const showModal = () => {
    setIsModalOpen(true);
  };

  const onSubmit = (values: { value: string }) => {
    const root: SaveTree["treeData"] = [
      { title: "root", key: "1", value: values.value, children: [] },
    ];

    saveTree(templateId, { treeData: root })
      .then(() => {
        setIsModalOpen(false);
        getTreeData();
      })
      .catch(notifyError("Could not save the root element"));
  };

  const handleCancel = () => {
    setIsModalOpen(false);
  };

  const onAssistantChange = (resource: ChangedResource) => {
    if (resource === "tree") getTreeData();
    else setElementsVersion((version) => version + 1);
  };

  const onOpenLink = () => {
    window.open(generatedTemplateLink, "_blank")?.focus();
  };

  if (notFound) {
    return (
      <main className="page">
        <Result
          status="404"
          title="Template not found"
          subTitle="It may have been deleted, or the link is wrong."
          extra={
            <Button
              type="primary"
              href="/templates"
              onClick={(event) => {
                // A plain click navigates inside the app; modified clicks keep the link's behaviour.
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                router.push("/templates");
              }}
            >
              Back to templates
            </Button>
          }
        />
      </main>
    );
  }

  return (
    <div className="editor">
      {/* One row for where you are and what you can do, so the editor keeps its height.
          A div: the app header (AppShell) is the page's banner. */}
      <div className="editor-header">
        <div className="editor-heading">
          <Link href="/templates" className="editor-back">
            <ArrowLeftOutlined /> Templates
          </Link>
          {/* The skeleton stays outside the heading: a <div> inside <h4> is invalid HTML. */}
          {template ? (
            <Typography.Title level={4} className="editor-title" ellipsis={{ tooltip: true }}>
              {template.name}
            </Typography.Title>
          ) : (
            <Skeleton.Input active size="small" />
          )}
        </div>
        <div className="editor-toolbar">
          <Button disabled={Boolean(templateTree.length)} onClick={showModal} type="primary">
            Add root element
          </Button>
          <Button onClick={onHandleGenerate} type="primary">
            Generate
          </Button>
          {/* "Send email", not "Send": the chat's own button is "Send". */}
          <Button
            icon={<SendOutlined />}
            disabled={templateTree.length === 0}
            onClick={() => setIsSendOpen(true)}
          >
            Send email
          </Button>
          <Typography.Link onClick={onOpenLink}>{generatedTemplateLink}</Typography.Link>
        </div>
      </div>
      <SendEmailModal
        open={isSendOpen}
        templateId={templateId}
        defaultSubject={template?.name}
        onClose={() => setIsSendOpen(false)}
      />
      <Modal
        title="Add root element"
        open={isModalOpen}
        onCancel={handleCancel}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        <AddRootElementForm onSubmit={onSubmit} onCancel={handleCancel} />
      </Modal>

      <div className="editor-workspace">
        <aside className="editor-chat" aria-label="AI assistant">
          <Typography.Title level={5}>AI assistant</Typography.Title>
          <div className="editor-chat-body">
            {/* A fresh chat per template: the history talks about this template's tree. */}
            <ChatPanel key={templateId} templateId={templateId} onChange={onAssistantChange} />
          </div>
        </aside>

        <main className="editor-main">
          <section aria-label="Preview">
            <Preview tree={templateTree} />
          </section>

          {/* Manual editing: collapsed by default, panels render on first open. */}
          <Collapse
            items={[
              {
                key: "tree",
                label: "Template tree",
                children: (
                  <TemplateTree
                    templateId={templateId}
                    treeData={templateTree}
                    refresh={getTreeData}
                  />
                ),
              },
              {
                key: "elements",
                label: "Elements",
                children: <Elements templateId={templateId} refreshKey={elementsVersion} />,
              },
            ]}
          />
        </main>
      </div>
    </div>
  );
};

export default Main;
