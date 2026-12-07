import { i18n } from "@lingui/core";

import { tournamentPushText } from "../content";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

describe("tournament notifications (proposal 0006)", () => {
  it("says what happened", () => {
    expect(tournamentPushText(i18n, { type: "tournament_match_ready", id: "T1", name: "Spring cup", match_id: "M1" })).toBe("Your match in Spring cup is ready. Say you are here on the match page.");
    expect(tournamentPushText(i18n, { type: "tournament_match_result", id: "T1", name: "Spring cup", match_id: "M1", winner_name: "Falcons", loser_name: "Hawks", score_winner: 2, score_loser: 0 })).toBe(
      "Falcons beat Hawks 2–0 in Spring cup.",
    );
    expect(tournamentPushText(i18n, { type: "tournament_champion", id: "T1", name: "Spring cup", champion: "P1", champion_name: "Falcons" })).toBe("Falcons won Spring cup!");
  });

  it("leaves other messages alone", () => {
    expect(tournamentPushText(i18n, { type: "user_joined", id: "u" })).toBeUndefined();
    expect(tournamentPushText(i18n, undefined)).toBeUndefined();
  });
});
