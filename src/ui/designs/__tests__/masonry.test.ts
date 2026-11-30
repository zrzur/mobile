// The wall wider than a phone: the web's masonry (Wall.tsx Grid, pack.ts)
import { laneOf, lanesFor, packWall } from "../grid";

describe("the wall's masonry", () => {
  it("holds as many lanes as the web's container queries", () => {
    expect(lanesFor(400)).toBe(1);
    expect(lanesFor(698)).toBe(2);
    expect(lanesFor(704)).toBe(3);
    expect(lanesFor(954)).toBe(4);
    expect(lanesFor(1600)).toBe(5);
  });

  it("gives fixed pieces the web's heights and a giant frame two lanes from three", () => {
    expect(laneOf("paint", false, 2)).toEqual({ span: "full", fixed: 292 });
    expect(laneOf("maker", false, 2).fixed).toBe(192);
    expect(laneOf("mood", false, 2).fixed).toBe(272);
    expect(laneOf("frame", true, 2).span).toBe(1);
    expect(laneOf("frame", true, 3).span).toBe(2);
    expect(laneOf("card", false, 3)).toEqual({ span: 1 });
  });

  it("puts each tile where the wall is lowest", () => {
    const spots = packWall(
      [
        { span: 1, rows: 300 },
        { span: 1, rows: 100 },
        { span: 1, rows: 100 },
        { span: 1, rows: 100 },
      ],
      2,
    );
    expect(spots.map((s) => s.col)).toEqual([0, 1, 1, 1]);
    expect(spots[3].row).toBe(200);
  });

  it("lets a band wait until the lanes under it are level", () => {
    const spots = packWall(
      [
        { span: 1, rows: 300 },
        { span: "full", rows: 100 },
        { span: 1, rows: 300 },
      ],
      2,
    );
    expect(spots[2]).toEqual({ col: 1, row: 0 });
    expect(spots[1]).toEqual({ col: 0, row: 300 });
  });
});
