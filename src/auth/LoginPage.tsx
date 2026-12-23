"use client";

import { Button, Form, Input } from "antd";
import Link from "next/link";
import React from "react";
import type { Login } from "../api/main.types";
import { useLogin } from "../queries/auth";
import AuthCard from "./AuthCard";
import { registerPath } from "./nextPath";

interface LoginPageProps {
  /** Where to go after signing in; already checked with safeNextPath(). */
  nextPath: string;
}

const LoginPage = ({ nextPath }: LoginPageProps) => {
  const loginMutation = useLogin();

  return (
    <AuthCard
      title="Sign in"
      nextPath={nextPath}
      error={loginMutation.error}
      footer={
        <>
          No account yet? <Link href={registerPath(nextPath)}>Create one</Link>
        </>
      }
    >
      <Form<Login>
        name="login"
        layout="vertical"
        requiredMark={false}
        onFinish={(values) => loginMutation.mutate(values)}
      >
        <Form.Item
          name="email"
          label="Email"
          rules={[{ required: true, type: "email", message: "Enter your email address" }]}
          validateTrigger="onSubmit"
        >
          <Input type="email" autoComplete="username" autoFocus />
        </Form.Item>
        <Form.Item
          name="password"
          label="Password"
          rules={[{ required: true, message: "Enter your password" }]}
        >
          <Input.Password autoComplete="current-password" maxLength={128} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" block loading={loginMutation.isPending}>
            Sign in
          </Button>
        </Form.Item>
      </Form>
    </AuthCard>
  );
};

export default LoginPage;
