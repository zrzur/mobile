import { tournamentLine } from "../tournamentLine";

describe("tournament system lines", () => {
  it("reads a match result as the API sends it", () => {
    expect(
      tournamentLine({ type: "tournament_match_result", id: "T1", name: "Spring cup", match_id: "M1", winner_name: "Falcons", loser_name: "Hawks", score_winner: 2, score_loser: 1 }),
    ).toEqual({ type: "tournament_match_result", id: "T1", name: "Spring cup", matchId: "M1", winner: "Falcons", loser: "Hawks", scoreWinner: 2, scoreLoser: 1, champion: undefined });
  });

  it("reads the champion", () => {
    expect(tournamentLine({ type: "tournament_champion", id: "T1", name: "Spring cup", champion: "P1", champion_name: "Falcons" })).toMatchObject({ champion: "Falcons", name: "Spring cup" });
  });

  it("skips a line without its tournament", () => {
    expect(tournamentLine({ type: "tournament_started", name: "Spring cup" })).toBeUndefined();
  });
});
