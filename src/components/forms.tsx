"use client";

import { useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Button, cx } from "./ui";

export type FormState = { error?: string; ok?: string } | undefined;
type Action = (state: FormState, fd: FormData) => Promise<FormState>;

/** A form bound to a server action, with pending state and inline error/success messages. */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  className,
  resetOnOk,
  footer,
}: {
  action: Action;
  children: ReactNode;
  submitLabel?: string | null;
  className?: string;
  resetOnOk?: boolean;
  footer?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (resetOnOk && state?.ok) ref.current?.reset();
  }, [state, resetOnOk]);
  return (
    <form ref={ref} action={formAction} className={cx("space-y-4", className)}>
      {children}
      {state?.error && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm whitespace-pre-line text-danger">{state.error}</p>}
      {state?.ok && <p className="rounded-md bg-green-500/10 px-3 py-2 text-sm text-ok">{state.ok}</p>}
      {(submitLabel || footer) && (
        <div className="flex flex-wrap items-center gap-2">
          {submitLabel && (
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : submitLabel}
            </Button>
          )}
          {footer}
        </div>
      )}
    </form>
  );
}

/** A select that saves as soon as it changes. */
export function QuickSelect({
  action,
  name,
  value,
  options,
  className,
}: {
  action: (fd: FormData) => Promise<void>;
  name: string;
  value: string;
  options: { value: string; label: string }[];
  className?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <form action={(fd) => start(() => action(fd))} className="inline-block">
      <select
        name={name}
        defaultValue={value}
        key={value}
        disabled={pending}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={cx(
          "h-8 rounded-md border border-border bg-surface px-2 text-sm outline-none focus:ring-2 focus:ring-fg/10",
          pending && "opacity-50",
          className,
        )}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </form>
  );
}

/** A button that runs a server action after a confirm() prompt. */
export function ConfirmButton({
  action,
  message,
  children,
  variant = "danger",
  size = "md",
}: {
  action: () => Promise<void>;
  message: string;
  children: ReactNode;
  variant?: "danger" | "secondary" | "ghost";
  size?: "sm" | "md";
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={pending}
      onClick={() => {
        if (confirm(message)) start(() => action());
      }}
    >
      {pending ? "Working…" : children}
    </Button>
  );
}

export function ActionButton({
  action,
  children,
  variant = "secondary",
  size = "sm",
}: {
  action: () => Promise<FormState | void>;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost" | "accent";
  size?: "sm" | "md";
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<FormState>(undefined);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await action();
            setMsg(r ?? undefined);
          })
        }
      >
        {pending ? "Working…" : children}
      </Button>
      {msg?.error && <span className="text-xs text-danger">{msg.error}</span>}
      {msg?.ok && <span className="text-xs text-ok">{msg.ok}</span>}
    </span>
  );
}

/** A checkbox that saves as soon as it is ticked/unticked. */
export function QuickCheckbox({
  action,
  checked,
  label,
  disabled,
}: {
  action: (value: boolean) => Promise<void>;
  checked: boolean;
  label: string;
  disabled?: boolean;
}) {
  const [pending, start] = useTransition();
  const [value, setValue] = useState(checked);
  return (
    <label className={cx("inline-flex cursor-pointer items-center gap-1.5 text-sm", (pending || disabled) && "opacity-60")}>
      <input
        type="checkbox"
        checked={value}
        disabled={pending || disabled}
        onChange={(e) => {
          const next = e.target.checked;
          setValue(next);
          start(() => action(next));
        }}
        className="h-4 w-4"
      />
      <span>{label}</span>
    </label>
  );
}
