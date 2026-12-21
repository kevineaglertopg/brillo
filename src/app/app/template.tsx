/** Remounts on every navigation, so each screen settles in instead of snapping. */
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="screen-in">{children}</div>;
}
