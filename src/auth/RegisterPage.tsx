"use client";

import { Button, Form, Input } from "antd";
import Link from "next/link";
import React from "react";
import type { Register } from "../api/main.types";
import { useRegister } from "../queries/auth";
import AuthCard from "./AuthCard";
import { loginPath } from "./nextPath";

interface RegisterPageProps {
  /** Where to go after signing up; already checked with safeNextPath(). */
  nextPath: string;
}

const RegisterPage = ({ nextPath }: RegisterPageProps) => {
  const registerMutation = useRegister();

  return (
    <AuthCard
      title="Create an account"
      nextPath={nextPath}
      error={registerMutation.error}
      footer={
        <>
          Already have an account? <Link href={loginPath(nextPath)}>Sign in</Link>
        </>
      }
    >
      <Form<Register>
        name="register"
        layout="vertical"
        requiredMark={false}
        onFinish={(values) => registerMutation.mutate(values)}
      >
        <Form.Item
          name="name"
          label="Name"
          rules={[{ required: true, whitespace: true, message: "Enter your name" }]}
        >
          <Input autoComplete="name" maxLength={100} autoFocus />
        </Form.Item>
        <Form.Item
          name="email"
          label="Email"
          rules={[{ required: true, type: "email", message: "Enter a valid email address" }]}
          validateTrigger="onSubmit"
        >
          <Input type="email" autoComplete="username" />
        </Form.Item>
        <Form.Item
          name="password"
          label="Password"
          // There is no email delivery yet, so nobody can reset a password by themselves.
          extra="At least 8 characters. Keep it safe: it cannot be reset by email yet."
          rules={[{ required: true, min: 8, message: "Use at least 8 characters" }]}
          validateTrigger="onSubmit"
        >
          <Input.Password autoComplete="new-password" maxLength={128} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" block loading={registerMutation.isPending}>
            Create account
          </Button>
        </Form.Item>
      </Form>
    </AuthCard>
  );
};

export default RegisterPage;
