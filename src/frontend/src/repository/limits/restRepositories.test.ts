import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { CreateLimitDTO, RestLimitDTO } from "./dto/limitDto";
import { RestLimitRepository } from "./restRepositories";

const LIMITS_URL = "/api/limits/";
const limit: CreateLimitDTO = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  createdAt: "2026-12-21T09:30:00Z",
  unit: "EUR",
  quantity: 40.50,
  period: "monthly",
  categoriesId: ["streaming"],
};
const saved: RestLimitDTO = {
  ...limit,
  usage: { used: 10.25, excludedByCategoryCount: 1, excludedByCurrencyCount: 0 },
};
const detailUrl = `${LIMITS_URL}${limit.id}/`;
const fetchMock = vi.fn<typeof fetch>();

function requestAt(index = 0) {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`Missing fetch call ${index}`);
  return { url: call[0], ...call[1], headers: new Headers(call[1]?.headers) };
}

describe("RestLimitRepository", () => {
  const repository = new RestLimitRepository(() => "access-token");

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  test("lists limits with usage and reads the current token on every request", async () => {
    let token = "first";
    const repository = new RestLimitRepository(() => token);
    fetchMock.mockResolvedValueOnce(Response.json([saved])).mockResolvedValueOnce(Response.json([]));

    await expect(repository.findAll()).resolves.toEqual([saved]);
    token = "second";
    await expect(repository.findAll()).resolves.toEqual([]);

    expect(requestAt()).toMatchObject({ url: LIMITS_URL, method: "GET" });
    expect(requestAt().headers.get("Authorization")).toBe("Bearer first");
    expect(requestAt(1).headers.get("Authorization")).toBe("Bearer second");
  });

  test("creates a limit using the client ID and sends null for all categories", async () => {
    const payload = { ...limit, categoriesId: null };
    const response = { ...saved, categoriesId: null };
    fetchMock.mockResolvedValueOnce(Response.json(response, { status: 201 }));

    await expect(repository.insert({ ...saved, ...payload })).resolves.toEqual(response);

    const request = requestAt();
    expect(request).toMatchObject({ url: LIMITS_URL, method: "POST" });
    expect(request.headers.get("Authorization")).toBe("Bearer access-token");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(request.body))).toEqual(payload);
  });

  test("patches only the provided settings and preserves explicit null", async () => {
    const changes = { categoriesId: null };
    const response = { ...saved, ...changes, usage: { ...saved.usage, used: 20.25 } };
    fetchMock.mockResolvedValueOnce(Response.json(response));

    await expect(repository.update(limit.id, changes)).resolves.toEqual(response);

    const request = requestAt();
    expect(request).toMatchObject({ url: detailUrl, method: "PATCH" });
    expect(request.headers.get("Authorization")).toBe("Bearer access-token");
    expect(request.headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(request.body))).toEqual(changes);
  });

  test("deletes by public ID without trying to parse a 204 response", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

    await expect(repository.remove(limit.id)).resolves.toBeUndefined();
    expect(requestAt()).toMatchObject({ url: detailUrl, method: "DELETE" });
    expect(requestAt().body).toBeUndefined();
    expect(requestAt().headers.get("Authorization")).toBe("Bearer access-token");
  });

  test("preserves the HTTP error as the cause", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ detail: "Not found" }, { status: 404 }));

    await expect(repository.remove(limit.id)).rejects.toMatchObject({
      message: "Could not delete limit",
      cause: { message: "HTTP 404" },
    });
  });

  test.each([
    ["invalid list shape", { results: [saved] }],
    ["empty category selection", [{ ...saved, categoriesId: [] }]],
    ["missing usage", [limit]],
    ["invalid unit", [{ ...saved, unit: "CHF" }]],
  ])("rejects a response with %s", async (_description, payload) => {
    fetchMock.mockResolvedValueOnce(Response.json(payload));

    await expect(repository.findAll()).rejects.toThrow("Could not fetch limits");
  });
});
