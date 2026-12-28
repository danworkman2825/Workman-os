"use client";

import dynamic from "next/dynamic";
import type { GameId } from "@/lib/games/dinos";
import type { GameProps } from "./kit";

// Games read saved progress and roll their puzzles in the browser, so they load there only.
const Loading = () => <div className="fixed inset-0 z-[80] bg-canvas" />;
const BOARDS: Record<GameId, React.ComponentType<GameProps>> = {
  spy: dynamic(() => import("./spy"), { ssr: false, loading: Loading }),
  match: dynamic(() => import("./match"), { ssr: false, loading: Loading }),
  count: dynamic(() => import("./count"), { ssr: false, loading: Loading }),
  shadow: dynamic(() => import("./shadow"), { ssr: false, loading: Loading }),
  next: dynamic(() => import("./next"), { ssr: false, loading: Loading }),
  feed: dynamic(() => import("./feed"), { ssr: false, loading: Loading }),
};

export function GameHost({ game, ...props }: GameProps & { game: GameId }) {
  const Board = BOARDS[game];
  return <Board {...props} />;
}
