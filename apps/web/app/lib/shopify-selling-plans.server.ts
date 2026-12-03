import { merchantSellingPlans, type HollerDatabase } from "@holler/db";
import { and, eq, isNull, sql } from "drizzle-orm";

import type { AdminGraphqlClient } from "./shopify-billing.server";
import { shopifyMerchantId } from "./shopify-ingestion.server";

const ORDER_SELLING_PLANS_QUERY = `#graphql
query HollerOrderSellingPlans($id: ID!) {
  order(id: $id) {
    lineItems(first: 250) {
      nodes {
        sellingPlan {
          sellingPlanId
          name
        }
      }
    }
  }
}`;

interface OrderSellingPlansResponse {
  data?: {
    order: {
      lineItems: {
        nodes: {
          sellingPlan: { sellingPlanId: string | null; name: string } | null;
        }[];
      };
    } | null;
  };
}

/**
 * Fills in Shopify's name for selling plans on an order that Holler has only
 * seen by ID. Order webhooks carry the plan ID but not its name, so this asks
 * the Admin API once per plan, the first time an order uses it. Best effort:
 * it never throws, because qualification only needs the ID.
 */
export async function nameSellingPlansFromShopify(
  db: HollerDatabase,
  admin: AdminGraphqlClient,
  shopDomain: string,
  orderGid: string,
): Promise<void> {
  const merchantId = shopifyMerchantId(shopDomain);
  try {
    const unnamed = await db.execute(sql`
      select distinct msp.shopify_selling_plan_id as id
      from merchant_selling_plans msp
      join order_line_items oli
        on oli.merchant_id = msp.merchant_id
        and oli.selling_plan_id = msp.shopify_selling_plan_id
      join orders o on o.merchant_id = oli.merchant_id and o.id = oli.order_id
      where msp.merchant_id = ${merchantId}
        and msp.shopify_name is null
        and o.shopify_order_id = ${orderGid}
    `);
    const pending = (unnamed.rows as { id: string }[]).map((row) => row.id);
    if (!pending.length) return;

    const response = await admin.graphql(ORDER_SELLING_PLANS_QUERY, {
      variables: { id: orderGid },
    });
    const body = (await response.json()) as OrderSellingPlansResponse;
    const names = new Map<string, string>();
    for (const node of body.data?.order?.lineItems.nodes ?? []) {
      const plan = node.sellingPlan;
      const name = plan?.name.trim().slice(0, 200);
      if (plan?.sellingPlanId && name && pending.includes(plan.sellingPlanId))
        names.set(plan.sellingPlanId, name);
    }
    for (const [planId, name] of names)
      await db
        .update(merchantSellingPlans)
        .set({ shopifyName: name, updatedAt: new Date() })
        .where(
          and(
            eq(merchantSellingPlans.merchantId, merchantId),
            eq(merchantSellingPlans.shopifySellingPlanId, planId),
            isNull(merchantSellingPlans.shopifyName),
          ),
        );
    console.info(
      JSON.stringify({
        event: "shopify.selling_plans_named",
        merchantId,
        pending: pending.length,
        named: names.size,
      }),
    );
  } catch (error) {
    console.warn(
      JSON.stringify({
        event: "shopify.selling_plan_naming_failed",
        merchantId,
        error: error instanceof Error ? error.message : "unknown",
      }),
    );
  }
}

/** The name shown for a plan: Shopify's name, else its ID. */
export function sellingPlanDisplayName(plan: {
  readonly shopifySellingPlanId: string;
  readonly shopifyName: string | null;
}): string {
  return (
    plan.shopifyName ??
    `Plan ${plan.shopifySellingPlanId.replace(/^gid:\/\/shopify\/SellingPlan\//, "")}`
  );
}
