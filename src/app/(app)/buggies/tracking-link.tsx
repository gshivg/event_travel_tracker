"use client";

import { useState } from "react";
import { Check, Copy, MessageCircle } from "lucide-react";
import { waHref } from "@/lib/phone";

/** Copy / WhatsApp the driver's personal tracking link. */
export function TrackingLink({ url, phone, driver, buggy }: { url: string; phone: string | null; driver: string | null; buggy: string }) {
  const [copied, setCopied] = useState(false);
  const msg =
    `Namaste ${driver ?? ""}! ${buggy} ke liye location link:\n${url}\n\n` +
    `Duty shuru karte hi link kholein aur "Start" dabayein. Phone charge par rakhein aur yeh page khula rakhein.\n` +
    `(Open the link and tap Start when your duty begins. Keep the page open and the phone charging.)`;
  const wa = waHref(phone, msg);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium hover:bg-subtle";
  return (
    <span className="inline-flex flex-wrap gap-1.5">
      <button
        type="button"
        className={btn}
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy tracking link"}
      </button>
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className={`${btn} text-green-700 dark:text-green-400`}>
          <MessageCircle size={13} /> Send link to driver
        </a>
      )}
    </span>
  );
}
