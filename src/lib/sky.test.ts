import { describe, expect, it } from "vitest";
import { layoutSky, type SkyOrder } from "./sky";

const order = (p: Partial<SkyOrder>): SkyOrder => ({ id: "1", name: "#1", storeName: "T", minute: 720, profit: 10, collected: 30, incomplete: false, ...p });

describe("cielo de hoy", () => {
  it("coloca cada pedido por hora y ordena por hora", () => {
    const { stars } = layoutSky([order({ id: "b", minute: 1080 }), order({ id: "a", minute: 360 })]);
    expect(stars.map((s) => [s.id, s.x])).toEqual([["a", 25], ["b", 75]]);
  });

  it("más beneficio, más alto; las pérdidas quedan bajo el horizonte y los 0 € justo en él", () => {
    const { stars, horizon } = layoutSky([order({ id: "gana", minute: 1, profit: 20 }), order({ id: "poco", minute: 2, profit: 5 }), order({ id: "cero", minute: 3, profit: 0 }), order({ id: "pierde", minute: 4, profit: -4 })]);
    const [gana, poco, cero, pierde] = stars.map((s) => s.y);
    expect(gana).toBeLessThan(poco);
    expect(poco).toBeLessThan(horizon);
    expect(cero).toBe(horizon);
    expect(pierde).toBeGreaterThan(horizon);
  });

  it("nunca se sale del cielo, ni sin pedidos ni con todos iguales o en pérdidas", () => {
    expect(layoutSky([])).toEqual({ stars: [], horizon: 88 });
    for (const profits of [[0], [5, 5], [-3, -900], [1e6, -1]]) {
      const { stars, horizon } = layoutSky(profits.map((profit, i) => order({ id: String(i), profit, collected: 0 })));
      for (const v of [horizon, ...stars.map((s) => s.y)]) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(100);
      }
    }
  });
});
