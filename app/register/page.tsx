import RegisterPage from "../../src/auth/RegisterPage";
import { safeNextPath } from "../../src/auth/nextPath";

interface RegisterRouteProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function RegisterRoute({ searchParams }: RegisterRouteProps) {
  return <RegisterPage nextPath={safeNextPath((await searchParams).next)} />;
}
