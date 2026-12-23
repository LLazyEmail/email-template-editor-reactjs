"use client";

import { LogoutOutlined, UserOutlined } from "@ant-design/icons";
import { Button, Dropdown, Typography } from "antd";
import React from "react";
import type { User } from "../api/main.types";
import { signOut } from "../auth/signOut";
import { useLogout } from "../queries/auth";

/** App header button with the signed-in user's name; the menu shows the email and signs out. */
const UserMenu = ({ user }: { user: User }) => {
  const logoutMutation = useLogout();
  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      menu={{
        items: [
          {
            key: "email",
            type: "group",
            label: <Typography.Text type="secondary">{user.email}</Typography.Text>,
          },
          { key: "sign-out", icon: <LogoutOutlined />, label: "Sign out" },
        ],
        onClick: ({ key }) => {
          if (key === "sign-out") void signOut(logoutMutation.mutateAsync);
        },
      }}
    >
      <Button
        type="text"
        aria-label={`Account: ${user.name}`}
        icon={<UserOutlined />}
        loading={logoutMutation.isPending}
        className="app-user"
      >
        <span className="app-user-name">{user.name}</span>
      </Button>
    </Dropdown>
  );
};

export default UserMenu;
