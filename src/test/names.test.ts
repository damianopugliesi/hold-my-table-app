import { duplicates, nameContaining, nameStarting } from "./names";

describe("names helpers", () => {
  it("nameContaining finds every part in any order and escapes regex characters", () => {
    const re = nameContaining("Cena", "martedì");
    expect(re.test("Modifica Cena, martedì")).toBe(true);
    expect(re.test("martedì Cena")).toBe(true);
    expect(re.test("Modifica Cena")).toBe(false);
    expect(nameContaining("T(1)").test("Azioni tavolo T(1)")).toBe(true);
    expect(nameContaining("T.1").test("Azioni tavolo TX1")).toBe(false);
  });

  it("nameStarting anchors the start and trims", () => {
    expect(nameStarting("Modifica ").test("Modifica Sala")).toBe(true);
    expect(nameStarting("Modifica").test("Non Modifica")).toBe(false);
  });

  it("duplicates lists the repeated names once per extra copy", () => {
    expect(duplicates(["a", "b", "a", "c", "a"])).toEqual(["a", "a"]);
    expect(duplicates(["a", "b"])).toEqual([]);
  });
});
