import {
  Form,
  useActionData,
  useLoaderData,
  useNavigation,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";

import { authenticatePortalMerchant } from "../lib/merchant-portal-auth.server";
import { sendOpsAlert, staffUrl } from "../lib/ops-alerts.server";
import {
  StoreWebhookKeyError,
  getStoreWebhookKeyStore,
  type StoreWebhookKeyErrorCode,
} from "../lib/store-webhook-keys.server";

/**
 * Where a merchant connects their store without installing an app: the
 * webhooks to create in Shopify admin, and a write-only field for the signing
 * key. Portal-only, because Shopify app installs verify with the app secret.
 */
export async function loader({ request }: LoaderFunctionArgs) {
  const { context } = await authenticatePortalMerchant(request);
  const status = await getStoreWebhookKeyStore().status(context.merchantId);
  return {
    shopDomain: status.shopDomain,
    savedAt: status.savedAt?.toISOString() ?? null,
    savedBy: status.savedBy,
    verifiedAt: status.verifiedAt?.toISOString() ?? null,
    webhookUrl:
      staffUrl("/webhooks/store") ??
      new URL("/webhooks/store", request.url).toString(),
  };
}

const errorMessages: Record<StoreWebhookKeyErrorCode, string> = {
  STORE_KEY_INVALID:
    "That doesn't look like a signing key. Copy the long string of letters and numbers after “signed with” and try again.",
  STORE_DOMAIN_MISSING:
    "Your account isn't linked to a Shopify store yet. Email Holler and we'll set it up.",
  STORE_KEY_ENCRYPTION_UNAVAILABLE:
    "We can't save keys right now. Please try again later or email Holler.",
};

export async function action({ request }: ActionFunctionArgs) {
  const { context, session } = await authenticatePortalMerchant(request);
  const form = await request.formData();
  try {
    const { replaced } = await getStoreWebhookKeyStore().save({
      merchantId: context.merchantId,
      key: form.get("key"),
      savedBy: session.email,
      actorId: session.actorId,
    });
    // Never throws; not awaited so a slow webhook doesn't delay the merchant.
    void sendOpsAlert(
      `${session.merchantName} ${replaced ? "replaced" : "saved"} its store webhook signing key in the portal.`,
    );
    return { ok: true as const };
  } catch (error) {
    if (error instanceof StoreWebhookKeyError)
      return { ok: false as const, error: errorMessages[error.code] };
    throw error;
  }
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export default function PortalStore() {
  const { shopDomain, savedAt, savedBy, verifiedAt, webhookUrl } =
    useLoaderData<typeof loader>();
  const result = useActionData<typeof action>();
  const saving = useNavigation().state === "submitting";

  return (
    <>
      <header className="shopify-app__header">
        <p className="eyebrow">Store connection</p>
        <h1>Connect your Shopify store</h1>
        <p>
          Holler learns about new orders through two webhooks you add in Shopify
          admin. Your signing key lets us confirm each order really came from
          your store.
        </p>
      </header>

      <section className="sheet-section">
        <header className="sheet-section__header">
          <h2>Status</h2>
        </header>
        <div className="shopify-app__card">
          {verifiedAt ? (
            <p>
              <strong>Connected.</strong> Your first order arrived{" "}
              {formatDate(verifiedAt)}.
            </p>
          ) : savedAt ? (
            <p>
              <strong>Key saved, waiting for an order.</strong> We&rsquo;ll show
              Connected as soon as your next order comes through.
            </p>
          ) : (
            <p>
              <strong>Not connected yet.</strong> Follow the steps below.
            </p>
          )}
          {savedAt ? (
            <p className="sheet-note">
              Key saved {formatDate(savedAt)}
              {savedBy ? ` by ${savedBy}` : ""}.
            </p>
          ) : null}
          {shopDomain ? (
            <p className="sheet-note">Store: {shopDomain}</p>
          ) : null}
        </div>
      </section>

      <section className="sheet-section">
        <header className="sheet-section__header">
          <h2>1. Add two webhooks in Shopify</h2>
        </header>
        <ol>
          <li>
            In Shopify admin, go to <strong>Settings</strong>, then{" "}
            <strong>Notifications</strong>, then <strong>Webhooks</strong>.
          </li>
          <li>
            Click <strong>Create webhook</strong>. Event:{" "}
            <strong>Order creation</strong>. Format: <strong>JSON</strong>. URL:{" "}
            <code>{webhookUrl}</code>. API version: the newest one.
          </li>
          <li>
            Create a second webhook the same way, with Event:{" "}
            <strong>Order update</strong>.
          </li>
        </ol>
        <p className="sheet-note">
          Please don&rsquo;t click Send test notification. It sends a made-up
          order that would show up as a real one.
        </p>
      </section>

      <section className="sheet-section">
        <header className="sheet-section__header">
          <h2>2. Paste your signing key</h2>
        </header>
        <p>
          Below your list of webhooks, Shopify shows &ldquo;Your webhooks will
          be signed with&hellip;&rdquo; followed by a long key. Copy it and
          paste it here. You can paste the whole sentence if that&rsquo;s
          easier.
        </p>
        <Form className="form-grid" method="post">
          <label className="full-span">
            <span>Signing key</span>
            <input
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              name="key"
              required
              spellCheck={false}
              type="password"
            />
            <small className="field-help">
              Stored encrypted. Holler never shows it again, here or anywhere
              else. {savedAt ? "Saving a new key replaces the old one." : ""}
            </small>
          </label>
          <div className="full-span">
            <button
              className="button button-primary"
              disabled={saving}
              type="submit"
            >
              {saving ? "Saving…" : savedAt ? "Replace key" : "Save key"}
            </button>
          </div>
        </Form>
        {result?.ok === false ? (
          <p className="save-notice save-notice--error" role="alert">
            {result.error}
          </p>
        ) : result?.ok ? (
          <p className="save-notice" role="status">
            Saved. We&rsquo;ll show Connected once your next order comes
            through.
          </p>
        ) : null}
      </section>
    </>
  );
}
