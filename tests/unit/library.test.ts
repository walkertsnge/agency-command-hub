import { describe, expect, it } from "vitest";
import { matchTemplate, rankTemplates, splitList } from "@/lib/sites/library";

const villa = { id: "1", name: "Coastal", verticals: ["villa_rental"], styles: ["premium", "fresh"], pages: ["Gallery", "Booking"] };
const grill = { id: "2", name: "Ember", verticals: ["restaurant"], styles: ["bold", "dark"], pages: ["Menu"] };
const plain = { id: "3", name: "Any", verticals: [], styles: ["minimal"], pages: [] };

describe("template matching", () => {
  it("scores business type, style words (English, Spanish, accents) and wanted pages, and says why", () => {
    const m = matchTemplate(villa, {
      vertical: "villa_rental",
      intake: { visual_identity: "Algo de lujo, luminoso y mediterráneo", pages_needed: "a gallery and a booking page" },
    });
    expect(m.score).toBe(5 + 2 + 2 + 2);
    expect(m.reasons[0]).toBe("Made for villa and holiday rentals");
    expect(m.reasons.join(" | ")).toMatch(/Premium look \(“lujo”/);
    expect(m.reasons.join(" | ")).toMatch(/Gallery, Booking/);
  });

  it("matches whole words only and ignores answers that are not text", () => {
    expect(matchTemplate(grill, { vertical: "clinic", intake: { visual_identity: "boldness", pages_needed: 42 } })).toEqual({ score: 0, reasons: [] });
  });

  it("ranks the best match first", () => {
    const ranked = rankTemplates([plain, villa, grill], { vertical: "restaurant", intake: { visual_identity: "dark and street" } });
    expect(ranked.map((r) => r.template.name)).toEqual(["Ember", "Any", "Coastal"]);
  });
});

describe("splitList", () => {
  it("trims, drops blanks and repeats", () => {
    expect(splitList(" Home, Gallery,,\nhome , Booking ")).toEqual(["Home", "Gallery", "Booking"]);
    expect(splitList(null)).toEqual([]);
  });
});
