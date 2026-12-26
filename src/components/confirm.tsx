/** Asks before an action that can't be undone. The first tap opens the question; only the button inside acts. */
export function Confirm({ label, question, small, children }: { label: string; question: string; small?: boolean; children: React.ReactNode }) {
  return (
    <details className="group">
      <summary className={`btn-danger cursor-pointer list-none group-open:hidden [&::-webkit-details-marker]:hidden ${small ? 'btn-sm' : ''}`}>{label}</summary>
      <div className="rounded-xl border border-red-200 bg-white p-3">
        <p className="mb-2 text-sm font-semibold">{question}</p>
        {children}
      </div>
    </details>
  );
}
