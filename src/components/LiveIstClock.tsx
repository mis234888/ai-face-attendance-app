"use client";

import { useEffect, useState } from "react";

export function LiveIstClock({ large = false }: { large?: boolean }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  if (!now) return <span className="tabular-nums">--:--:-- IST</span>;

  const time = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(now);

  const date = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(now);

  if (large) {
    return (
      <div className="text-right">
        <div className="text-3xl font-bold tracking-tight tabular-nums text-white">{time} <span className="text-sm font-medium text-blue-300">IST</span></div>
        <div className="text-xs text-slate-300">{date}</div>
      </div>
    );
  }

  return (
    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
      {date} &bull; {time} IST
    </div>
  );
}
