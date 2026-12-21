import { describe, expect, it } from "vitest";
import { bend, layoutSky, minuteToX, type SkyOrder } from "./sky";

const order = (p: Partial<SkyOrder>): SkyOrder => ({ id: "1", name: "#1", storeName: "T", minute: 720, profit: 10, collected: 30, incomplete: false, ...p });

describe("cielo de hoy", () => {
  it("coloca cada pedido por hora y ordena por hora", () => {
    const { stars } = layoutSky([order({ id: "b", minute: 1080 }), order({ id: "a", minute: 360 })]);
    expect(stars.map((s) => [s.id, s.x])).toEqual([["a", minuteToX(360)], ["b", minuteToX(1080)]]);
  });

  it("más beneficio, más alto; las pérdidas quedan bajo el horizonte y los 0 € justo en él", () => {
    const { stars, horizon } = layoutSky([order({ id: "gana", minute: 1, profit: 20 }), order({ id: "poco", minute: 2, profit: 5 }), order({ id: "cero", minute: 3, profit: 0 }), order({ id: "pierde", minute: 4, profit: -4 })]);
    const [gana, poco, cero, pierde] = stars.map((s) => s.y);
    expect(gana).toBeLessThan(poco);
    expect(poco).toBeLessThan(horizon);
    expect(cero).toBeCloseTo(horizon + bend(minuteToX(3)), 1);
    expect(pierde).toBeGreaterThan(horizon);
  });

  it("la altura sobre el horizonte curvo es proporcional al beneficio a cualquier hora", () => {
    const { stars } = layoutSky([order({ id: "a", minute: 0, profit: 40 }), order({ id: "b", minute: 720, profit: 20 }), order({ id: "c", minute: 1439, profit: -10 })]);
    const [a, b, c] = stars.map((s) => s.base - s.y);
    expect(a / b).toBeCloseTo(2, 1);
    expect(c / b).toBeCloseTo(-0.5, 1);
  });

  it("nunca se sale del cielo, ni sin pedidos ni con todos iguales o en pérdidas", () => {
    expect(layoutSky([])).toEqual({ stars: [], horizon: 82 });
    for (const profits of [[0], [5, 5], [-3, -900], [1e6, -1]]) {
      const { stars, horizon } = layoutSky(profits.map((profit, i) => order({ id: String(i), profit, collected: 0 })));
      for (const v of [horizon, ...stars.map((s) => s.y)]) {
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThan(100);
      }
    }
  });
});
