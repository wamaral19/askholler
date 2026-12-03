import { randomBytes } from "node:crypto";

import { auditEvents, merchantStoreWebhookKeys, merchants } from "@holler/db";
import {
  EnvelopeEncryptionService,
  type DataKeyProvider,
} from "@holler/providers";
import {
  createIsolatedTestDatabase,
  persistedCanonicalIds as ids,
  seedPersistedCanonicalFlow,
  testDatabaseUrl,
  type IsolatedTestDatabase,
} from "@holler/testkit";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  StoreWebhookKeyStore,
  normalizeStoreWebhookKey,
} from "./store-webhook-keys.server";

const KEY = "a".repeat(32) + "0123456789abcdef0123456789abcdef";
const OTHER_KEY = "b".repeat(64);

class MemoryKms implements DataKeyProvider {
  private readonly key = randomBytes(32);
  decrypts = 0;
  async generateDataKey() {
    return {
      plaintextKey: Buffer.from(this.key),
      encryptedKey: "opaque-kms-ciphertext",
      keyVersion: "1",
    };
  }
  async decryptDataKey() {
    this.decrypts += 1;
    return Buffer.from(this.key);
  }
}

describe("store webhook key input", () => {
  it("accepts the bare key or Shopify's whole sentence", () => {
    expect(normalizeStoreWebhookKey(`  ${KEY}\n`)).toBe(KEY);
    expect(
      normalizeStoreWebhookKey(`Your webhooks will be signed with ${KEY}.`),
    ).toBe(KEY);
  });

  it("refuses anything else", () => {
    for (const value of [
      undefined,
      "",
      "short",
      `${KEY} extra`,
      `my key is ${KEY}`,
      "<script>".repeat(8),
    ])
      expect(() => normalizeStoreWebhookKey(value)).toThrow(
        "STORE_KEY_INVALID",
      );
  });
});

const databaseUrl = testDatabaseUrl();

describe.skipIf(databaseUrl === undefined)("store webhook key store", () => {
  let isolated: IsolatedTestDatabase;
  let kms: MemoryKms;
  let store: StoreWebhookKeyStore;
  const actorId = "00000000-0000-7000-8000-000000009301";

  beforeAll(async () => {
    isolated = await createIsolatedTestDatabase(databaseUrl!);
    await seedPersistedCanonicalFlow(isolated.db);
    await isolated.db
      .update(merchants)
      .set({ shopDomain: "acme.myshopify.com" })
      .where(eq(merchants.id, ids.merchant));
    kms = new MemoryKms();
    store = new StoreWebhookKeyStore(
      isolated.db,
      new EnvelopeEncryptionService(
        kms,
        "projects/p/locations/l/keyRings/r/cryptoKeys/k",
      ),
    );
  }, 30_000);

  afterAll(async () => isolated?.close());

  it("saves the key encrypted and reports only its status", async () => {
    expect((await store.status(ids.merchant)).savedAt).toBeNull();
    await expect(
      store.save({
        merchantId: ids.merchant,
        key: KEY,
        savedBy: "founder@acme.com",
        actorId,
      }),
    ).resolves.toEqual({ replaced: false });

    const [row] = await isolated.db
      .select()
      .from(merchantStoreWebhookKeys)
      .where(eq(merchantStoreWebhookKeys.merchantId, ids.merchant));
    expect(row!.encryptedKey).not.toContain(KEY);
    expect(row!.shopDomain).toBe("acme.myshopify.com");

    const status = await store.status(ids.merchant);
    expect(status).toMatchObject({
      shopDomain: "acme.myshopify.com",
      savedBy: "founder@acme.com",
      verifiedAt: null,
    });
    expect(JSON.stringify(status)).not.toContain(KEY);

    const [audit] = await isolated.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.action, "store_webhook_key.saved"));
    expect(audit!.metadata).toEqual({
      shopDomain: "acme.myshopify.com",
      replaced: false,
    });
  });

  it("decrypts once per stored key and records the first verified delivery", async () => {
    const before = kms.decrypts;
    expect(await store.keyFor("acme.myshopify.com")).toEqual({
      key: KEY,
      verified: false,
    });
    await store.markVerified("acme.myshopify.com");
    expect(await store.keyFor("acme.myshopify.com")).toEqual({
      key: KEY,
      verified: true,
    });
    expect(kms.decrypts - before).toBe(1);
    expect(await store.keyFor("other.myshopify.com")).toBeUndefined();
  });

  it("replaces the key and waits for a fresh delivery", async () => {
    await expect(
      store.save({
        merchantId: ids.merchant,
        key: OTHER_KEY,
        savedBy: "ops@acme.com",
        actorId,
      }),
    ).resolves.toEqual({ replaced: true });
    expect(await store.keyFor("acme.myshopify.com")).toEqual({
      key: OTHER_KEY,
      verified: false,
    });
  });

  it("refuses to save without encryption", async () => {
    await expect(
      new StoreWebhookKeyStore(isolated.db, undefined).save({
        merchantId: ids.merchant,
        key: KEY,
        savedBy: "founder@acme.com",
        actorId,
      }),
    ).rejects.toThrow("STORE_KEY_ENCRYPTION_UNAVAILABLE");
  });
});
