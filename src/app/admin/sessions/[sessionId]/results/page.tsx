import { redirect } from "next/navigation";

export default async function SessionResultsRedirectPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  redirect(`/admin/results?sessionId=${encodeURIComponent(sessionId)}`);
}
