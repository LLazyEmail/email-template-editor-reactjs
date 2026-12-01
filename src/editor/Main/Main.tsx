"use client";

import { Button, Collapse, Modal, Skeleton, Typography, notification } from "antd";
import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { saveTree, getTree, generate } from "../../api/main";
import { SaveTree, TreeNodeData } from "../../api/main.types";
import TemplateTree from "./TemplateTree/TemplateTree";
import AddRootElementForm from "./AddRootElementForm/AddRootElementForm";
import Elements from "./Elements/Elements";
import Preview from "./Preview/Preview";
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
  const [templateTree, setTemplateTree] = useState<TreeNodeData[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [generatedTemplateLink, setGeneratedTemplateLink] = useState("");
  const [elementsVersion, setElementsVersion] = useState(0);

  const getTreeData = useCallback(() => {
    getTree(templateId)
      .then((data) => {
        setTemplateTree(data);
      })
      .catch(notifyError("Could not load the template tree"));
  }, [templateId]);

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

  return (
    <div className="editor">
      {/* A div: the app header (AppShell) is the page's banner. */}
      <div className="editor-toolbar">
        <Button disabled={Boolean(templateTree.length)} onClick={showModal} type="primary">
          Add root element
        </Button>
        <Button onClick={onHandleGenerate} type="primary">
          Generate
        </Button>
        <Typography.Link onClick={onOpenLink}>{generatedTemplateLink}</Typography.Link>
      </div>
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
