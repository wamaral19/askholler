import { randomUUID } from "node:crypto";

import {
  auditEvents,
  merchantStoreWebhookKeys,
  merchants,
  type HollerDatabase,
} from "@holler/db";
import type { EncryptedEnvelope } from "@holler/providers";
import { and, eq, isNull } from "drizzle-orm";

import { getPiiEnvelopeService } from "./customer-private.server";
import { getShopifyIngestionDatabase } from "./shopify-ingestion.server";

/**
 * Store webhook signing keys that merchants paste into the portal. Each key is
 * envelope-encrypted under the PII Cloud KMS key, bound to its shop domain, and
 * never returned to the browser. The webhook route decrypts it once per
 * process and caches the plaintext until the stored ciphertext changes.
 */

const PREFIX = "swk1:";
const KEY = /^[A-Za-z0-9_\-+/=]{32,256}$/;

export type StoreWebhookKeyErrorCode =
  | "STORE_KEY_INVALID"
  | "STORE_DOMAIN_MISSING"
  | "STORE_KEY_ENCRYPTION_UNAVAILABLE";

export class StoreWebhookKeyError extends Error {
  constructor(readonly code: StoreWebhookKeyErrorCode) {
    super(code);
    this.name = "StoreWebhookKeyError";
  }
}

/**
 * Accepts the key alone, or the whole line Shopify shows ("Your webhooks will
 * be signed with 1a2b…"), since merchants often copy the sentence.
 */
export function normalizeStoreWebhookKey(value: unknown): string {
  if (typeof value !== "string")
    throw new StoreWebhookKeyError("STORE_KEY_INVALID");
  const words = value
    .trim()
    .replace(/[.\s]+$/, "")
    .split(/\s+/);
  const key = words[words.length - 1] ?? "";
  if (words.length > 1 && !/signed with$/i.test(words.slice(0, -1).join(" ")))
    throw new StoreWebhookKeyError("STORE_KEY_INVALID");
  if (!KEY.test(key)) throw new StoreWebhookKeyError("STORE_KEY_INVALID");
  return key;
}

export interface StoreKeyEnvelopes {
  encrypt(
    plaintext: string,
    context: Readonly<Record<string, string>>,
  ): Promise<EncryptedEnvelope>;
  decrypt(
    envelope: EncryptedEnvelope,
    context: Readonly<Record<string, string>>,
  ): Promise<string>;
}

export interface StoreWebhookKeyStatus {
  readonly shopDomain: string | null;
  readonly savedAt: Date | null;
  readonly savedBy: string | null;
  readonly verifiedAt: Date | null;
}

function context(shopDomain: string) {
  return { purpose: "shopify_store_webhook_key", shopDomain };
}

export class StoreWebhookKeyStore {
  private readonly cache = new Map<
    string,
    { encryptedKey: string; key: string }
  >();

  constructor(
    private readonly db: HollerDatabase,
    private readonly envelopes: StoreKeyEnvelopes | undefined,
  ) {}

  /** What the portal shows: never the key, only whether and when it was saved. */
  async status(merchantId: string): Promise<StoreWebhookKeyStatus> {
    const [row] = await this.db
      .select({
        shopDomain: merchants.shopDomain,
        savedAt: merchantStoreWebhookKeys.savedAt,
        savedBy: merchantStoreWebhookKeys.savedBy,
        verifiedAt: merchantStoreWebhookKeys.verifiedAt,
      })
      .from(merchants)
      .leftJoin(
        merchantStoreWebhookKeys,
        eq(merchantStoreWebhookKeys.merchantId, merchants.id),
      )
      .where(eq(merchants.id, merchantId));
    return {
      shopDomain: row?.shopDomain ?? null,
      savedAt: row?.savedAt ?? null,
      savedBy: row?.savedBy ?? null,
      verifiedAt: row?.verifiedAt ?? null,
    };
  }

  /** Saves or replaces the merchant's key; a new key waits for a fresh delivery. */
  async save(input: {
    merchantId: string;
    key: unknown;
    savedBy: string;
    actorId: string;
    now?: Date;
  }): Promise<{ replaced: boolean }> {
    const key = normalizeStoreWebhookKey(input.key);
    if (!this.envelopes)
      throw new StoreWebhookKeyError("STORE_KEY_ENCRYPTION_UNAVAILABLE");
    const [merchant] = await this.db
      .select({ shopDomain: merchants.shopDomain })
      .from(merchants)
      .where(eq(merchants.id, input.merchantId));
    const shopDomain = merchant?.shopDomain?.toLowerCase();
    if (!shopDomain) throw new StoreWebhookKeyError("STORE_DOMAIN_MISSING");

    const envelope = await this.envelopes.encrypt(key, context(shopDomain));
    const encryptedKey = `${PREFIX}${Buffer.from(JSON.stringify(envelope)).toString("base64url")}`;
    const now = input.now ?? new Date();
    let replaced = false;
    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ merchantId: merchantStoreWebhookKeys.merchantId })
        .from(merchantStoreWebhookKeys)
        .where(eq(merchantStoreWebhookKeys.merchantId, input.merchantId));
      replaced = existing !== undefined;
      const values = {
        shopDomain,
        encryptedKey,
        keyVersion: envelope.keyVersion,
        savedBy: input.savedBy,
        savedAt: now,
        verifiedAt: null,
        updatedAt: now,
      };
      await tx
        .insert(merchantStoreWebhookKeys)
        .values({ merchantId: input.merchantId, ...values })
        .onConflictDoUpdate({
          target: merchantStoreWebhookKeys.merchantId,
          set: values,
        });
      await tx.insert(auditEvents).values({
        id: randomUUID(),
        merchantId: input.merchantId,
        actorId: input.actorId,
        action: "store_webhook_key.saved",
        subjectType: "merchant",
        subjectId: input.merchantId,
        metadata: { shopDomain, replaced },
        occurredAt: now,
      });
    });
    this.cache.delete(shopDomain);
    return { replaced };
  }

  /** The stored key for a shop, decrypted, or undefined when none is saved. */
  async keyFor(
    shopDomain: string,
  ): Promise<{ key: string; verified: boolean } | undefined> {
    const [row] = await this.db
      .select({
        encryptedKey: merchantStoreWebhookKeys.encryptedKey,
        verifiedAt: merchantStoreWebhookKeys.verifiedAt,
      })
      .from(merchantStoreWebhookKeys)
      .where(eq(merchantStoreWebhookKeys.shopDomain, shopDomain));
    if (!row) {
      this.cache.delete(shopDomain);
      return undefined;
    }
    const verified = row.verifiedAt !== null;
    const cached = this.cache.get(shopDomain);
    if (cached?.encryptedKey === row.encryptedKey)
      return { key: cached.key, verified };
    if (!this.envelopes || !row.encryptedKey.startsWith(PREFIX))
      throw new StoreWebhookKeyError("STORE_KEY_ENCRYPTION_UNAVAILABLE");
    const envelope = JSON.parse(
      Buffer.from(row.encryptedKey.slice(PREFIX.length), "base64url").toString(
        "utf8",
      ),
    ) as EncryptedEnvelope;
    const key = await this.envelopes.decrypt(envelope, context(shopDomain));
    this.cache.set(shopDomain, { encryptedKey: row.encryptedKey, key });
    return { key, verified };
  }

  /** Records the first delivery that verified with the saved key. */
  async markVerified(shopDomain: string, now = new Date()): Promise<void> {
    await this.db
      .update(merchantStoreWebhookKeys)
      .set({ verifiedAt: now, updatedAt: now })
      .where(
        and(
          eq(merchantStoreWebhookKeys.shopDomain, shopDomain),
          isNull(merchantStoreWebhookKeys.verifiedAt),
        ),
      );
  }
}

let store: StoreWebhookKeyStore | undefined;
export function getStoreWebhookKeyStore(): StoreWebhookKeyStore {
  store ??= new StoreWebhookKeyStore(
    getShopifyIngestionDatabase(),
    getPiiEnvelopeService(),
  );
  return store;
}
