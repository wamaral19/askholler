CREATE TABLE "merchant_selling_plans" (
	"id" uuid PRIMARY KEY NOT NULL,
	"merchant_id" uuid NOT NULL,
	"shopify_selling_plan_id" text NOT NULL,
	"shopify_name" text,
	"first_seen_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "order_line_items" ADD COLUMN "selling_plan_id" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "selling_plans_captured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "merchant_selling_plans" ADD CONSTRAINT "merchant_selling_plans_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "merchant_selling_plans_shopify_uidx" ON "merchant_selling_plans" USING btree ("merchant_id","shopify_selling_plan_id");