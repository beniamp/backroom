"use client";

import { useEffect } from "react";
import { syncLocalTimezone } from "./actions/profile";

export function TimezoneSync({ timeZone }: { timeZone: string }) {
  useEffect(() => {
    const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (localTimeZone && localTimeZone !== timeZone) {
      void syncLocalTimezone(localTimeZone).catch(() => undefined);
    }
  }, [timeZone]);

  return null;
}
