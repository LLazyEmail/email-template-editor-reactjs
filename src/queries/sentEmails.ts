import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getSentEmail, listSentEmails, sendEmail } from "../api/main";
import type { SendEmail } from "../api/main.types";
import { queryKeys } from "./keys";

export const useSentEmails = (workspaceId: string) =>
  useQuery({
    queryKey: queryKeys.sentEmails.list(workspaceId),
    queryFn: () => listSentEmails(workspaceId),
  });

/** One log entry with its HTML. Loads only while `id` is set. An entry never changes once sent. */
export const useSentEmail = (id: string | null) =>
  useQuery({
    queryKey: queryKeys.sentEmails.detail(id ?? ""),
    queryFn: () => getSentEmail(id!),
    enabled: id !== null,
    staleTime: Infinity,
  });

export function useSendEmail(templateId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: SendEmail) => sendEmail(templateId, data),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sentEmails.lists });
    },
  });
}
