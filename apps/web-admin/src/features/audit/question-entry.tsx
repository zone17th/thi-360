"use client";
import { useQuestion } from "@/features/questions/queries";
import { usePermissions } from "@/features/session/session-provider";
import { useLabels } from "./shared";

export function QuestionEntry({ id }: { id: string }) {
  const { can } = usePermissions();
  return can("AUDIT.VIEW") && can("QUESTION.VIEW") ? (
    <VerifiedQuestion id={id} />
  ) : null;
}
function VerifiedQuestion({ id }: { id: string }) {
  const q = useQuestion(id),
    t = useLabels();
  if (q.isError || q.isFetching || q.data?.id !== id) return null;
  const returnTo = "/questions/" + encodeURIComponent(id) + "/versions";
  return (
    <a
      className="underline"
      href={
        "/audit?" +
        new URLSearchParams({ targetType: "QUESTION", targetId: id, returnTo })
      }
    >
      {t.title}
    </a>
  );
}
