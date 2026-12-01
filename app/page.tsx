import { redirect } from "next/navigation";

/** The editor opens from the templates list, so the home page is that list. */
export default function HomePage() {
  redirect("/templates");
}
