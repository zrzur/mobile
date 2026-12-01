import { glassInk } from "../glass";

jest.mock("../parts", () => ({}));

describe("glass rows", () => {
  it("use the status bubble's dark glass with white words", () => {
    const g = glassInk({ glassFill: "rgba(0,0,0,0.42)", glassEdge: "rgba(255,255,255,0.18)", onOverlay: "#FFFFFF" });
    expect(g.fill).toBe("rgba(0,0,0,0.42)");
    expect(g.edge).toBe("rgba(255,255,255,0.18)");
    expect(g.text).toBe("#FFFFFF");
  });
});
