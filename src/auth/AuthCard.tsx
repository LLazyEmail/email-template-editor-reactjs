"use client";

import { Alert, Card, Typography } from "antd";
import { useRouter } from "next/navigation";
import React, { useEffect } from "react";
import { errorMessage } from "../api/errors";
import { useCurrentUser } from "../queries/auth";
import "./AuthCard.css";

interface AuthCardProps {
  title: string;
  /** Where a signed-in user belongs instead of here. */
  nextPath: string;
  /** Why the last attempt failed. */
  error: unknown;
  /** The link to the other form. */
  footer: React.ReactNode;
  children: React.ReactNode;
}

/** Frame of the sign-in and sign-up forms. Leaves for `nextPath` as soon as someone is signed in. */
const AuthCard = ({ title, nextPath, error, footer, children }: AuthCardProps) => {
  const router = useRouter();
  const signedIn = Boolean(useCurrentUser().data);

  useEffect(() => {
    if (signedIn) router.replace(nextPath);
  }, [signedIn, nextPath, router]);

  return (
    <main className="auth-page">
      <Card className="auth-card">
        <Typography.Title level={3}>{title}</Typography.Title>
        {error ? (
          <Alert className="auth-error" type="error" showIcon title={errorMessage(error)} />
        ) : null}
        {children}
        <Typography.Text type="secondary">{footer}</Typography.Text>
      </Card>
    </main>
  );
};

export default AuthCard;
