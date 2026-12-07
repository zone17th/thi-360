"use client";
import { useEffect, useState } from "react";
import { cleanFilter, ticketContext } from "../support/filters";

function allowedReturn(path:string){
  if(/^\/(?:attempts|orders|users|support\/tickets|questions)\/[\w-]+(?:\/versions)?$/.test(path))return true;
  const [route,search,...rest]=path.split("?");
  if(route && /^\/(?:orders|attempts)\/[\w-]+$/.test(route) && search && !rest.length)
    return ticketContext(new URLSearchParams(search)) === "?"+search;
  if(!route||!/^\/support\/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(route)||rest.length)return false;
  return !search||cleanFilter(new URLSearchParams(search)).toString()===search;
}

// A return parameter alone never establishes that the user visited the source.
export function useReturnPath(path: string | null, scope: string) {
  const [verified, setVerified] = useState<{
    scope: string;
    path: string;
  } | null>(null);
  useEffect(() => {
    if (
      !path ||
      !allowedReturn(path)
    )
      return;
    const key = "journal-return",
      marker = JSON.stringify({ scope, path });
    const ref = document.referrer ? new URL(document.referrer) : null;
    if (
      ref?.href === location.origin + path ||
      history.state?.journalSource === marker ||
      (ref?.origin === location.origin &&
        ref.pathname === "/audit" &&
        ref.searchParams.get("returnTo") === path &&
        sessionStorage.getItem(key) === marker)
    ) {
      history.replaceState({ ...history.state, journalSource: marker }, "");
      sessionStorage.setItem(key, marker);
      setVerified({ scope, path });
    }
  }, [path, scope]);
  return verified?.scope === scope && verified.path === path ? path : null;
}
