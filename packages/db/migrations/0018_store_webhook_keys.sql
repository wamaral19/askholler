CREATE TABLE "merchant_store_webhook_keys" (
	"merchant_id" uuid PRIMARY KEY NOT NULL,
	"shop_domain" text NOT NULL,
	"encrypted_key" text NOT NULL,
	"key_version" text NOT NULL,
	"saved_by" text NOT NULL,
	"saved_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "merchant_store_webhook_keys" ADD CONSTRAINT "merchant_store_webhook_keys_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "merchant_store_webhook_keys_shop_uidx" ON "merchant_store_webhook_keys" USING btree ("shop_domain");