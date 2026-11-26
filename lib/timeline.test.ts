import assert from "node:assert/strict";
import test from "node:test";
import { getHijriYear, getHijriYearLabel } from "./timeline";

test("Hijri years distinguish before and after the Hijra", () => {
  assert.equal(getHijriYear(621), -1);
  assert.equal(getHijriYearLabel(621), "1 BH");

  assert.equal(getHijriYear(622), 1);
  assert.equal(getHijriYearLabel(622), "1 AH");

  assert.equal(getHijriYear(623), 2);
  assert.equal(getHijriYearLabel(623), "2 AH");

  assert.equal(getHijriYear(0), -622);
  assert.equal(getHijriYearLabel(0), "622 BH");
});
