import { MessageCircle, Phone } from "lucide-react";
import { telHref, waHref } from "@/lib/phone";
import { cx } from "./ui";

/** One-tap call + WhatsApp buttons. */
export function Contact({ phone, message, name, compact }: { phone?: string | null; message?: string; name?: string | null; compact?: boolean }) {
  const tel = telHref(phone);
  const wa = waHref(phone, message);
  if (!tel) return <span className="text-sm text-muted">{name ? `${name} · ` : ""}no phone</span>;
  const btn = "inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs font-medium hover:bg-subtle";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {!compact && (
        <span className="mr-1 text-sm">
          {name && <span className="font-medium">{name} </span>}
          <span className="text-muted tabular-nums">{phone}</span>
        </span>
      )}
      <a href={tel} className={btn} aria-label={`Call ${name ?? phone}`}>
        <Phone size={13} /> {compact ? null : "Call"}
      </a>
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className={cx(btn, "text-green-700 dark:text-green-400")} aria-label="WhatsApp">
          <MessageCircle size={13} /> {compact ? null : "WhatsApp"}
        </a>
      )}
    </span>
  );
}
