"use client";

import { Dropdown, MenuProps, Skeleton, Tree, Modal, notification } from "antd";
import { notifyError } from "../notifyError";
// import type { DataNode, TreeProps } from "antd/es/tree";
import React, { useState } from "react";
import { AddElementFormValues, ModalState, TemplateTreeProps } from "./TemplateTree.types";

import EditElementForm from "./EditElementForm/EditElementForm";
import { TemplateTree as TemplateTreeNode } from "../../../types";
import type { UpdateTreeNode } from "../../../api/main.types";
import {
  useAddTreeNode,
  useDeleteTreeNode,
  useTree,
  useUpdateTreeNode,
} from "../../../queries/tree";
import AddElementForm from "./AddElementForm/AddElementForm";
import { buildElementNode, buildHtmlNode } from "./nodeBuilders";

type MenuInfo = Parameters<NonNullable<MenuProps["onClick"]>>[0];

/** The template's tree (shared with the editor's preview); every change reloads it. */
const TemplateTree = ({ templateId }: TemplateTreeProps) => {
  // Main shows the error when the tree cannot be loaded.
  const treeQuery = useTree(templateId);
  const addMutation = useAddTreeNode(templateId);
  const updateMutation = useUpdateTreeNode(templateId);
  const deleteMutation = useDeleteTreeNode(templateId);
  const [modalAddElement, setModalAddElement] = useState<ModalState>({
    isOpen: false,
    data: null,
  });
  const [modalEditElement, setModalEditElement] = useState<ModalState>({
    isOpen: false,
    data: null,
  });

  const items: MenuProps["items"] = [
    {
      label: "Add",
      key: "add",
    },
    {
      label: "Edit",
      key: "edit",
    },
    {
      label: "Delete",
      key: "delete",
    },
  ];

  const handleMenuClick = (e: MenuInfo, item: TemplateTreeNode) => {
    const map: Record<string, (() => void) | undefined> = {
      add: () => setModalAddElement({ isOpen: true, data: item }),
      edit: () => setModalEditElement({ isOpen: true, data: item }),
      delete: () => {
        deleteMutation
          .mutateAsync({ key: item.key as string })
          .catch(notifyError("Could not delete the node"));
      },
    };

    map[e.key]?.();

    // message.info("Click on menu item.");
  };

  const onSubmitModalEdit = (values: UpdateTreeNode) => {
    updateMutation
      .mutateAsync({
        value: values.value,
        key: values.key,
        title: values.title,
      })
      .then(() => setModalEditElement({ isOpen: false, data: null }))
      .catch(notifyError("Could not update the node"));

    // const root: SaveTree["treeData"] = [
    //   { title: "root", key: "1", value: values.value, children: [] },
    // ];

    // saveTree({ treeData: root }).then(() => {
    //   setIsModalOpen(false);
    //   getTreeData()
    // });
  };

  const onSubmitModalAdd = (formValues: AddElementFormValues) => {
    const { currentItemKey, values, element } = formValues;

    if (values.type === "element" && !element) {
      notification.error({ title: "Error: element not found" });

      return;
    }

    const data =
      values.type === "element" && element
        ? buildElementNode({
            parentKey: currentItemKey,
            title: values.title,
            elementValue: element.value,
            fills: values.children,
          })
        : buildHtmlNode({
            parentKey: currentItemKey,
            title: values.title,
            value: values.value ?? "",
          });

    addMutation.mutateAsync(data).catch(notifyError("Could not add the node"));

    setModalAddElement({ isOpen: false, data: null });
  };

  const handleCancelModalEdit = () => {
    setModalEditElement({ isOpen: false, data: null });
  };

  const handleCancelModalAdd = () => {
    setModalAddElement({ isOpen: false, data: null });
  };

  // Rendered once loaded: defaultExpandAll only expands the nodes the Tree mounts with.
  if (!treeQuery.data) return <Skeleton active />;

  return (
    <>
      <Tree
        defaultExpandAll
        treeData={treeQuery.data}
        titleRender={(item) => (
          <Dropdown
            menu={{ items, onClick: (e) => handleMenuClick(e, item) }}
            trigger={["contextMenu"]}
          >
            <span>{item.title as string}</span>
          </Dropdown>
        )}
      />
      <Modal
        title="Edit element"
        open={modalEditElement.isOpen}
        onCancel={handleCancelModalEdit}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        {modalEditElement.data ? (
          <EditElementForm
            data={modalEditElement.data}
            onSubmit={onSubmitModalEdit}
            onCancel={handleCancelModalEdit}
          />
        ) : null}
      </Modal>

      <Modal
        title="Add element"
        open={modalAddElement.isOpen}
        onCancel={handleCancelModalAdd}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        {modalAddElement.data ? (
          <AddElementForm
            templateId={templateId}
            data={modalAddElement.data}
            onSubmit={onSubmitModalAdd}
            onCancel={handleCancelModalAdd}
          />
        ) : null}
      </Modal>
    </>
  );
};

export default TemplateTree;
