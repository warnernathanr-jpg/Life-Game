"use client";

import { useEffect } from "react";
import { syncWidgets } from "@/lib/native-widgets";

/** iPhone app only: updates the home screen widgets when the account's tasks or coins change (`version`). */
export function PhoneWidgets({ userId, version }: { userId: string; version: string }) {
  useEffect(() => void syncWidgets(userId), [userId, version]);
  return null;
}
