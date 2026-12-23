"use client";

import { DownOutlined, PlusOutlined } from "@ant-design/icons";
import { Button, Dropdown } from "antd";
import { usePathname, useRouter } from "next/navigation";
import React, { useState } from "react";
import { notifyError } from "../editor/Main/notifyError";
import { useCreateWorkspace } from "../queries/workspaces";
import TemplateNameModal from "../templates/TemplateNameModal";
import { useCurrentWorkspace } from "./WorkspaceContext";
import { WORKSPACE_NAME_MAX_LENGTH } from "./limits";

const NEW = "new";

/** App header menu with the user's workspaces: switch to one or create another. */
const WorkspaceSwitcher = () => {
  const router = useRouter();
  const pathname = usePathname();
  const { current, workspaces, select } = useCurrentWorkspace();
  const [creating, setCreating] = useState(false);
  const createMutation = useCreateWorkspace();

  const switchTo = (id: string) => {
    select(id);
    // The open template belongs to the workspace the user just left.
    if (pathname?.startsWith("/templates/")) router.push("/templates");
  };

  const onCreate = (name: string) =>
    createMutation
      .mutateAsync(name)
      .then((created) => {
        setCreating(false);
        switchTo(created.id);
      })
      .catch(notifyError("Could not create the workspace"));

  return (
    <>
      <Dropdown
        trigger={["click"]}
        menu={{
          items: [
            ...workspaces.map(({ id, name }) => ({ key: id, label: name })),
            { type: "divider" },
            { key: NEW, icon: <PlusOutlined />, label: "New workspace" },
          ],
          selectable: true,
          selectedKeys: [current.id],
          onClick: ({ key }) => (key === NEW ? setCreating(true) : switchTo(key)),
        }}
      >
        <Button type="text" className="app-workspace" aria-label={`Workspace: ${current.name}`}>
          <span className="app-workspace-name">{current.name}</span>
          <DownOutlined />
        </Button>
      </Dropdown>
      <TemplateNameModal
        open={creating}
        title="New workspace"
        okText="Create"
        maxLength={WORKSPACE_NAME_MAX_LENGTH}
        onSubmit={onCreate}
        onCancel={() => setCreating(false)}
      />
    </>
  );
};

export default WorkspaceSwitcher;
