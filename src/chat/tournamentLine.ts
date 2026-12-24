/**
 * The tournament system lines (proposal 0006, "Server integration"; backend
 * v0::SystemMessage::Tournament*). The SDK is older than them and turns them
 * into text, so they are read from the API's own object (sdk/rawSystem).
 */

/** A tournament line as the API sends it (backend v0::SystemMessage::Tournament*) */
export type TournamentLine = {
  type: string;
  id: string;
  name: string;
  matchId?: string;
  winner?: string;
  loser?: string;
  scoreWinner?: number;
  scoreLoser?: number;
  champion?: string;
};

export function tournamentLine(raw: Record<string, unknown>): TournamentLine | undefined {
  const str = (v: unknown) => (typeof v === "string" ? v : undefined);
  const id = str(raw.id);
  if (!id) return undefined;
  return {
    type: raw.type as string,
    id,
    name: str(raw.name) ?? "",
    matchId: str(raw.match_id),
    winner: str(raw.winner_name),
    loser: str(raw.loser_name),
    scoreWinner: typeof raw.score_winner === "number" ? raw.score_winner : undefined,
    scoreLoser: typeof raw.score_loser === "number" ? raw.score_loser : undefined,
    champion: str(raw.champion_name),
  };
}
