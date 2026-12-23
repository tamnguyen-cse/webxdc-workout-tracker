import { describe, expect, it } from "vitest";

import { personalResults } from "@/lib/personal";

describe("personalResults", () => {
  it("fills every calculator from complete body data", () => {
    const r = personalResults({ height: 180, weight: 75, gender: "m", age: 31, freq: 4 });
    expect(r).toMatchObject({ range: [59.9, 80.7], bmr: 1725, tdee: 2674, protein: [120, 165] });
    expect(r.bmi).toBeCloseTo(23.148, 3);
    expect(r.act?.factor).toBe(1.55);
  });

  it("reads numbers kept as text, and 0 workouts a week as sedentary", () => {
    const r = personalResults({ height: "165", weight: "52.5", gender: "f", age: "45", freq: "0" });
    expect(r).toMatchObject({ range: [50.4, 67.8], bmr: 1170, tdee: 1404, protein: [84, 116] });
    expect(r.bmi).toBeCloseTo(19.284, 3);
    expect(r.act?.factor).toBe(1.2);
  });

  it("gives only what the filled fields allow, ignoring values out of range", () => {
    const none = { bmi: null, range: null, bmr: null, tdee: null, act: null, protein: null };
    expect(personalResults({ height: "", weight: 90, gender: "m", age: "", freq: 20 })).toEqual({
      ...none,
      protein: [144, 198],
    });
    expect(personalResults({ height: 99, weight: 400, gender: "f", age: 14, freq: "" })).toEqual(
      none,
    );
  });
});
