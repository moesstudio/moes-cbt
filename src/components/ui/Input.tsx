import React, { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  label?: string;
  helperText?: string;
  error?: string;
  size?: "sm" | "md" | "lg";
  leftIcon?: React.ReactNode;
}

const inputSizes = {
  sm: "h-9 text-sm px-3",
  md: "h-10 text-sm px-3.5",
  lg: "h-11 text-base px-4",
};

export const TextInput = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      helperText,
      error,
      size = "md",
      leftIcon,
      id,
      className = "",
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const msgId = `${inputId}-msg`;
    const hasMessage = Boolean(error || helperText);

    return (
      <div className="space-y-1.5 w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-text tracking-tight"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span
              className="absolute left-3 text-text-muted pointer-events-none inline-flex items-center"
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : undefined}
            aria-describedby={hasMessage ? msgId : undefined}
            className={`w-full bg-surface text-text placeholder:text-text-muted rounded-md border transition duration-150 outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:border-accent disabled:bg-surface-subtle disabled:opacity-60 ${
              error ? "border-danger focus-visible:ring-danger focus-visible:border-danger" : "border-border-input"
            } ${leftIcon ? "pl-9" : ""} ${inputSizes[size]} ${className}`}
            {...props}
          />
        </div>
        {hasMessage && (
          <p
            id={msgId}
            className={`text-xs ${error ? "text-danger font-medium" : "text-text-muted"}`}
          >
            {error ?? helperText}
          </p>
        )}
      </div>
    );
  }
);

TextInput.displayName = "TextInput";

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<InputProps, "type">
>(({ className = "", ...props }, ref) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative w-full">
      <TextInput
        ref={ref}
        type={visible ? "text" : "password"}
        className={`pr-10 ${className}`}
        {...props}
      />
      <button
        type="button"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
        className="absolute right-2.5 top-[30px] p-1 rounded-sm text-text-muted hover:text-text hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
      >
        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  );
});

PasswordInput.displayName = "PasswordInput";
