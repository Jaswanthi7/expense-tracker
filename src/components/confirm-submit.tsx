"use client";

/**
 * Submit button that asks for confirmation before its form runs.
 * Used for destructive actions (delete) where there is no undo.
 */
export function ConfirmSubmit({
  message,
  children,
  className,
  "aria-label": ariaLabel,
}: {
  message: string;
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <button
      type="submit"
      aria-label={ariaLabel}
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
