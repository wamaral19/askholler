import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loader } from "./outreach-open-pixel";
import { action } from "./outreach-open-tracking";

const { register, recordFetch, getStatus } = vi.hoisted(() => ({
  register: vi.fn(),
  recordFetch: vi.fn(),
  getStatus: vi.fn(),
}));

vi.mock("../lib/outreach-open-tracking.server", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../lib/outreach-open-tracking.server")
  >()),
  outreachTrackingStore: () => ({ register, recordFetch, getStatus }),
}));

const origin = "https://app.example.test";
const key = "a".repeat(64);

function managementRequest(body: object, authorization = `Bearer ${key}`) {
  return action({
    request: new Request(`${origin}/api/outreach/open-tracking`, {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }),
  });
}

function fetchPixel(url: string, method = "GET") {
  return loader({
    request: new Request(url, { method }),
    params: { pixel: new URL(url).pathname.split("/").at(-1) },
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_BASE_URL", origin);
  vi.stubEnv("OUTREACH_TRACKING_KEY", key);
  vi.stubEnv("DATABASE_URL", "postgres://localhost/disposable");
});

afterEach(() => vi.unstubAllEnvs());

it("records a valid GIF fetch but ignores a HEAD request or altered signature", async () => {
  const id = randomUUID();
  const registration = await managementRequest({ operation: "register", id });
  const { url } = await registration.json();
  expect(register).toHaveBeenCalledWith(id);
  expect(new URL(url).origin).toBe(origin);
  expect((await fetchPixel(url, "HEAD")).body).toBeNull();
  const altered = url.replace(`${id}.`, `${randomUUID()}.`);
  expect((await fetchPixel(altered)).status).toBe(200);
  expect(recordFetch).not.toHaveBeenCalled();
  const response = await fetchPixel(url);
  expect(response.headers.get("Content-Type")).toBe("image/gif");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  expect(
    Buffer.from(await response.arrayBuffer())
      .subarray(0, 6)
      .toString(),
  ).toBe("GIF89a");
  expect(recordFetch).toHaveBeenCalledExactlyOnceWith(id);
});

it("restricts registration and fetch status to an authenticated caller", async () => {
  const id = randomUUID();
  expect(
    (await managementRequest({ operation: "register", id }, "Bearer wrong"))
      .status,
  ).toBe(404);
  expect(
    (
      await managementRequest({
        operation: "register",
        id: "test@example.test",
      })
    ).status,
  ).toBe(400);
  expect(
    (await managementRequest({ operation: "status", ids: [id] }, "")).status,
  ).toBe(404);
  expect(register).not.toHaveBeenCalled();
  expect(getStatus).not.toHaveBeenCalled();
  getStatus.mockResolvedValueOnce([{ id, lastFetchedAt: null }]);
  const result = await managementRequest({ operation: "status", ids: [id] });
  expect(await result.json()).toEqual({
    pixels: [{ id, lastFetchedAt: null }],
  });
});
