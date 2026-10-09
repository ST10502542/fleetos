import { describe, expect, it } from "vitest";
import { listHref } from "@/components/deliveries/list-href";

describe("listHref", () => {
  it("omits defaults", () => expect(listHref({ page: 1 })).toBe("/deliveries"));
  it("keeps every filter and page in a stable order", () =>
    expect(listHref({ status: "in_transit", delayed: true, exception: true, page: 3 })).toBe("/deliveries?status=in_transit&delayed=1&exception=1&page=3"));
  it("drops falsy toggles", () => expect(listHref({ status: "delivered", delayed: undefined, exception: false as never, page: 1 })).toBe("/deliveries?status=delivered"));
});
