"use client";
import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { Page } from "./types";
import { useToast } from "@/components/providers";
export function useList<T>(resource: string) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams.get("q") || "";
  const [q, setQ] = useState(urlQuery);
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  useEffect(() => {
    setQ(urlQuery);
  }, [urlQuery]);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const query = useQuery({
    queryKey: [resource, term, page, status],
    queryFn: () =>
      api<Page<T>>(
        `/${resource}?q=${encodeURIComponent(term)}&page=${page}&limit=12${status ? "&status=" + status : ""}`,
      ),
  });
  return {
    ...query,
    q,
    setQ,
    page,
    setPage,
    status,
    setStatus: (value: string) => {
      setStatus(value);
      setPage(1);
    },
  };
}
export function useSave<T>(
  fn: (value: T) => Promise<unknown>,
  message: string,
  onDone?: () => void,
) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => {
      await client.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "me",
      });
      toast(message);
      onDone?.();
    },
  });
}
