"use client";
import { ErrorBox } from "@/components/ui";
export default function ConsoleError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return <ErrorBox error={error} retry={reset} />;
}
