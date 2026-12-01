"use client";

import { Empty } from "antd";
import React, { useMemo } from "react";
import EmailFrame from "./EmailFrame";
import { renderTemplate, type PreviewNode } from "./renderTemplate";

interface PreviewProps {
  tree: PreviewNode[];
}

/** Shows the email the current tree renders to, in a sandboxed frame (see EmailFrame). */
const Preview = ({ tree }: PreviewProps) => {
  const html = useMemo(() => renderTemplate(tree), [tree]);

  if (tree.length === 0) {
    return (
      <Empty description="No email yet. Ask the assistant to build one, or add a root element." />
    );
  }

  return <EmailFrame className="preview-frame" html={html} />;
};

export default Preview;
