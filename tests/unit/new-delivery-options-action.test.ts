import { describe, expect, it } from "vitest";
import { STATUSES, STATUS_LABEL, PAGE_SIZE, INSTRUCTIONS_MAX_LENGTH } from "@/server/dto";
import { getNewDeliveryOptionsAction } from "@/server/actions/deliveries";

describe("dto runtime re-exports", () => {
  it("exposes constants", () => {
    expect(STATUSES).toHaveLength(5);
    expect(STATUS_LABEL.in_transit).toBe("In transit");
    expect(PAGE_SIZE).toBe(25);
    expect(INSTRUCTIONS_MAX_LENGTH).toBe(1000);
  });
  it("action is exported as a function", () => expect(typeof getNewDeliveryOptionsAction).toBe("function"));
});
