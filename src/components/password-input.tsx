"use client";

import { useState } from "react";
import { EyeIcon, EyeOffIcon } from "~/components/dashboard/icons";
import { cn } from "~/lib/utils";

/**
 * A password field with a show/hide toggle, so people can check what they
 * typed (especially on phones) before submitting. The toggle is a real,
 * labelled button with `type="button"`, so pressing it never submits the form.
 */
export function PasswordInput({
  id,
  name,
  autoComplete,
  className,
  minLength,
  placeholder = "••••••••",
}: {
  id: string;
  name: string;
  autoComplete: "current-password" | "new-password";
  className?: string;
  minLength?: number;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required
        autoComplete={autoComplete}
        minLength={minLength}
        placeholder={placeholder}
        // Hidden-to-visible shouldn't trigger autocorrect or capitalisation
        // on mobile keyboards.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn(className, "pr-12")}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        aria-controls={id}
        className="absolute inset-y-0 right-1 my-auto flex size-10 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-500"
      >
        {visible ? (
          <EyeOffIcon className="size-[18px]" />
        ) : (
          <EyeIcon className="size-[18px]" />
        )}
      </button>
    </div>
  );
}
