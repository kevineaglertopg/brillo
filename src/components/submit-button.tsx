'use client';

import { useFormStatus } from 'react-dom';

/** A form's main button. While the form is being sent it shows a moving stripe and can't be pressed twice. */
export function SubmitButton({ className = 'btn-primary', disabled, children }: { className?: string; disabled?: boolean; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button className={`${className} ${pending ? 'btn-busy' : ''}`} disabled={disabled || pending} aria-busy={pending || undefined}>{children}</button>;
}
