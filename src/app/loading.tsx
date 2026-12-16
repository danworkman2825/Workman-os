/**
 * Shown the instant a tab is tapped, while the screen's live data loads.
 * Next prefetches this with every nav link, so taps never sit on the old screen.
 */
export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading"
      className="mx-auto flex min-h-dvh max-w-[1080px] flex-col gap-4 px-5 pb-10 pt-[max(22px,env(safe-area-inset-top))] md:px-8"
    >
      <div className="wos-shimmer h-3 w-24 rounded" />
      <div className="wos-shimmer h-10 w-64 max-w-full rounded-btn" />
      <div className="wos-shimmer h-36 rounded-card" />
      <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="wos-shimmer h-28 rounded-card" />
        ))}
      </div>
      <div className="wos-shimmer h-24 rounded-card" />
    </main>
  );
}
