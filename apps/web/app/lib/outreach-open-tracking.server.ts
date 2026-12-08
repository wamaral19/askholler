import { createHmac, timingSafeEqual } from "node:crypto";
import { createDatabase, outreachOpenPixels } from "@holler/db";
import { and, eq, gt, inArray, lt, sql } from "drizzle-orm";

const uuidV4 =
  "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const outreachPixelId = new RegExp(`^${uuidV4}$`);
const pixelPath = new RegExp(`^(${uuidV4})[.]([A-Za-z0-9_-]{43})[.]gif$`);
const retentionCutoff = sql`now() - interval '90 days'`;
let database: ReturnType<typeof createDatabase>["db"] | undefined;

export function getOutreachTrackingConfig() {
  const {
    OUTREACH_TRACKING_KEY: key,
    APP_BASE_URL: appUrl,
    DATABASE_URL: databaseUrl,
  } = process.env;
  if (!key || !/^[a-f0-9]{64}$/.test(key) || !appUrl || !databaseUrl)
    return null;
  return { key, appUrl, databaseUrl };
}

export function equalTrackingValue(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function signPixel(id: string, key: string) {
  return createHmac("sha256", Buffer.from(key, "hex"))
    .update(`holler:outreach-pixel:v1:${id}`)
    .digest("base64url");
}

export function trackingPixelUrl(id: string, key: string, appUrl: string) {
  return new URL(`/o/${id}.${signPixel(id, key)}.gif`, appUrl).href;
}

export function verifyTrackingPixel(pixel: string | undefined, key: string) {
  const match = pixel && pixelPath.exec(pixel);
  const id = match?.[1];
  const signature = match?.[2];
  if (!id || !signature) return null;
  return equalTrackingValue(signature, signPixel(id, key)) ? id : null;
}

export function outreachTrackingStore(databaseUrl: string) {
  const db = (database ??= createDatabase(databaseUrl).db);
  return {
    async register(id: string) {
      await db
        .delete(outreachOpenPixels)
        .where(lt(outreachOpenPixels.createdAt, retentionCutoff));
      await db.insert(outreachOpenPixels).values({ id }).onConflictDoNothing();
    },
    async recordFetch(id: string) {
      await db
        .update(outreachOpenPixels)
        .set({
          lastFetchedAt: sql`greatest(${outreachOpenPixels.lastFetchedAt}, clock_timestamp())`,
        })
        .where(
          and(
            eq(outreachOpenPixels.id, id),
            gt(outreachOpenPixels.createdAt, retentionCutoff),
          ),
        );
    },
    async getStatus(ids: string[]) {
      return db
        .select({
          id: outreachOpenPixels.id,
          lastFetchedAt: outreachOpenPixels.lastFetchedAt,
        })
        .from(outreachOpenPixels)
        .where(
          and(
            inArray(outreachOpenPixels.id, ids),
            gt(outreachOpenPixels.createdAt, retentionCutoff),
          ),
        );
    },
  };
}
