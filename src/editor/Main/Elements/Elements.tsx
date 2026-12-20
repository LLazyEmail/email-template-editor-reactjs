"use client";

import React, { useState } from "react";
import { Button, Empty, Flex, Listy, Modal } from "antd";
import { Element } from "../../../api/main.types";
import {
  useAddElement,
  useDeleteElement,
  useElements,
  useUpdateElement,
} from "../../../queries/elements";
import AddElementForm from "./AddElementForm/AddElementForm";
import { ModalState } from "./EditElementForm/EditElementForm.types";
import EditElementForm from "./EditElementForm/EditElementForm";
import { notifyError, useErrorNotification } from "../notifyError";
import "./Elements.css";

interface ElementsProps {
  /** Elements belong to a template; this one's library is shown and changed. */
  templateId: string;
}

/** The library reloads by itself after changes here or elsewhere (e.g. by the AI assistant). */
const Elements = ({ templateId }: ElementsProps) => {
  const [isModalOpenAddElement, setIsModalOpenAddElement] = useState(false);
  const [modalEditElement, setModalEditElement] = useState<ModalState>({
    isOpen: false,
    data: null,
  });
  const elementsQuery = useElements(templateId);
  const addMutation = useAddElement(templateId);
  const updateMutation = useUpdateElement(templateId);
  const deleteMutation = useDeleteElement(templateId);
  useErrorNotification(elementsQuery.error, "Could not load the elements");

  const elements = elementsQuery.data ?? [];

  const handleCancelAddElement = () => {
    setIsModalOpenAddElement(false);
  };

  const showModalAddElement = () => {
    setIsModalOpenAddElement(true);
  };

  const onSubmitAddElement = (values: Omit<Element, "key">) => {
    addMutation
      .mutateAsync({
        key: new Date().toISOString() + "1",
        value: values.value,
        title: values.title,
      })
      .then(() => setIsModalOpenAddElement(false))
      .catch(notifyError("Could not add the element"));
  };

  const onSubmitEditElement = (values: Element) => {
    updateMutation
      .mutateAsync({
        value: values.value,
        key: values.key,
        title: values.title,
      })
      .then(() => setModalEditElement({ isOpen: false, data: null }))
      .catch(notifyError("Could not update the element"));
  };

  const onShowModalEditElement = (item: Element) => {
    setModalEditElement({
      isOpen: true,
      data: item,
    });
  };

  const handleCancelEditElement = () => {
    setModalEditElement({ isOpen: false, data: null });
  };

  const onDeleteElement = (item: Element) => {
    deleteMutation
      .mutateAsync({ key: item.key })
      .catch(notifyError("Could not delete the element"));
  };

  return (
    <>
      <div className="element-list">
        <div className="element-list-header">
          <Button type="primary" onClick={showModalAddElement}>
            Add element
          </Button>
        </div>
        {elements.length === 0 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
        ) : (
          <Listy
            items={elements}
            rowKey="key"
            classNames={{ item: "element-list-item" }}
            itemRender={(item) => (
              <Flex className="element-list-row" justify="space-between" align="center">
                <span className="element-list-title">{item.title}</span>
                <Flex className="element-list-actions" gap="small">
                  <Button onClick={() => onShowModalEditElement(item)}>edit</Button>
                  <Button danger onClick={() => onDeleteElement(item)}>
                    Delete
                  </Button>
                </Flex>
              </Flex>
            )}
          />
        )}
      </div>

      <Modal
        title="Add element"
        open={isModalOpenAddElement}
        onCancel={handleCancelAddElement}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        <AddElementForm onSubmit={onSubmitAddElement} onCancel={handleCancelAddElement} />
      </Modal>

      <Modal
        title="Edit element"
        open={modalEditElement.isOpen}
        onCancel={handleCancelEditElement}
        footer={null}
        width={1000}
        destroyOnHidden
      >
        {modalEditElement.data ? (
          <EditElementForm
            onSubmit={onSubmitEditElement}
            data={modalEditElement.data}
            onCancel={handleCancelEditElement}
          />
        ) : null}
      </Modal>
    </>
  );
};

export default Elements;
