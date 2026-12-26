/** Shown right after a tap, while the next screen loads. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" className="skeleton space-y-5">
      <div className="h-9 w-48 rounded-lg bg-slate-200" />
      <div className="h-36 rounded-2xl bg-slate-200" />
      <div className="space-y-px overflow-hidden rounded-xl">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-22 bg-slate-200" />)}
      </div>
    </div>
  );
}
