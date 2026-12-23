import LoginPage from "../../src/auth/LoginPage";
import { safeNextPath } from "../../src/auth/nextPath";

interface LoginRouteProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LoginRoute({ searchParams }: LoginRouteProps) {
  return <LoginPage nextPath={safeNextPath((await searchParams).next)} />;
}
