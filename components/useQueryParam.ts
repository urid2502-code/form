"use client";
import { useEffect, useState } from "react";

/** Reads a query-string value after mount (static export has no server-side search params). */
export function useQueryParam(name: string): string | null | undefined {
  const [v, setV] = useState<string | null | undefined>(undefined);
  useEffect(() => { setV(new URLSearchParams(window.location.search).get(name)); }, [name]);
  return v;
}
