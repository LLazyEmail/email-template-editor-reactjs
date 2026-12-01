import Main from "../../../src/editor/Main/Main";

export default async function TemplatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // `key`: opening another template starts the editor (tree, chat, modals) from scratch.
  return <Main key={id} templateId={id} />;
}
