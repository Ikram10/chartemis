"use client";

import { wallTime } from "@chartemis/core";
import { useSyncExternalStore } from "react";
import { SessionIndicator, type IndicatorSettings } from "./session-indicator";

function subscribe(listener: () => void) {
  const timer = setInterval(listener, 15_000);
  return () => clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / 60_000);

/** The session moon on the live clock of the settings' time zone. Empty until the browser knows the time. */
export function LiveSessionIndicator({ settings }: { settings: IndicatorSettings }) {
  const minute = useSyncExternalStore(subscribe, currentMinute, () => null);
  if (minute === null) return <span aria-hidden className="inline-block h-8 w-8" />;
  return <SessionIndicator now={wallTime(new Date(minute * 60_000), settings.timeZone)} settings={settings} />;
}
