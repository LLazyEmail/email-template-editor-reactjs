"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button, Empty, Flex, Listy, Modal } from "antd";
import { addElement, deleteElement, getAllElements, updateElement } from "../../../api/main";
import { Element } from "../../../api/main.types";
import AddElementForm from "./AddElementForm/AddElementForm";
import { ModalState } from "./EditElementForm/EditElementForm.types";
import EditElementForm from "./EditElementForm/EditElementForm";
import { notifyError } from "../notifyError";
import "./Elements.css";

interface ElementsProps {
  /** Elements belong to a template; this one's library is shown and changed. */
  templateId: string;
  /** Change this value to reload the list after elements were changed elsewhere (e.g. by the AI assistant). */
  refreshKey?: number;
}

const Elements = ({ templateId, refreshKey = 0 }: ElementsProps) => {
  const [isModalOpenAddElement, setIsModalOpenAddElement] = useState(false);
  const [modalEditElement, setModalEditElement] = useState<ModalState>({
    isOpen: false,
    data: null,
  });
  const [elements, setElements] = useState<Element[]>([]);

  const getElements = useCallback(() => {
    getAllElements(templateId)
      .then((data) => {
        setElements(data);
      })
      .catch(notifyError("Could not load the elements"));
  }, [templateId]);

  useEffect(() => {
    getElements();
  }, [getElements, refreshKey]);

  const handleCancelAddElement = () => {
    setIsModalOpenAddElement(false);
  };

  const showModalAddElement = () => {
    setIsModalOpenAddElement(true);
  };

  const onSubmitAddElement = (values: Omit<Element, "key">) => {
    addElement(templateId, {
      key: new Date().toISOString() + "1",
      value: values.value,
      title: values.title,
    })
      .then(() => {
        setIsModalOpenAddElement(false);
        getElements();
      })
      .catch(notifyError("Could not add the element"));
  };

  const onSubmitEditElement = (values: Element) => {
    updateElement(templateId, {
      value: values.value,
      key: values.key,
      title: values.title,
    })
      .then(() => {
        getElements();
        setModalEditElement({ isOpen: false, data: null });
      })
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
    deleteElement(templateId, {
      key: item.key,
    })
      .then(() => {
        getElements();
      })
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
