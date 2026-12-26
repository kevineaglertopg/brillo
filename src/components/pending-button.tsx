'use client';

import { useFormStatus } from 'react-dom';

/** Submit button that shows it is working and can't be pressed twice. */
export function PendingButton({ children, busy, className = '', disabled, ...props }: React.ComponentProps<'button'> & { busy?: string }) {
  const { pending } = useFormStatus();
  return (
    <button {...props} className={className} disabled={disabled || pending} aria-busy={pending}>
      {pending && <span aria-hidden className="size-4 shrink-0 rounded-full border-2 border-current border-r-transparent motion-safe:animate-spin" />}
      {pending && busy ? busy : children}
    </button>
  );
}
