"use client";

import React from "react";
import "./EmailFrame.css";

interface EmailFrameProps {
  /** The email's HTML. Untrusted: written by users, the AI assistant, or stored with a sent email. */
  html: string;
  /** Accessible name of the frame. */
  title?: string;
  /** Extra class, e.g. to size the frame for its screen. */
  className?: string;
}

/**
 * Shows email HTML in a fully sandboxed iframe: no scripts, forms, popups or top-level
 * navigation, and an opaque origin that cannot read the editor's storage (where the AI API key
 * lives). Do not add `allow-scripts` or `allow-same-origin`.
 */
const EmailFrame = ({ html, title = "Email preview", className }: EmailFrameProps) => (
  <iframe
    className={className ? `email-frame ${className}` : "email-frame"}
    title={title}
    sandbox=""
    referrerPolicy="no-referrer"
    srcDoc={html}
  />
);

export default EmailFrame;
