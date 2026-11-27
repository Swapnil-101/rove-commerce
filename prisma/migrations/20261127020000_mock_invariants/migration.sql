ALTER TABLE "Listing" ADD CONSTRAINT published_values_valid CHECK (("publishedPriceCents" IS NULL OR "publishedPriceCents">0) AND ("publishedInventory" IS NULL OR "publishedInventory">=0));
ALTER TABLE "MockMarketplaceOrder" ADD CONSTRAINT mock_order_total_positive CHECK ("totalCents">0);
ALTER TABLE "MockMarketplaceOrder" ADD CONSTRAINT mock_order_state_valid CHECK (status IN ('PENDING','IMPORTED','FAILED'));
ALTER TABLE "Marketplace" ADD CONSTRAINT marketplace_connection_valid CHECK ("connectionStatus" IN ('CONNECTED','DISCONNECTED'));
ALTER TABLE "MarketplaceSyncRun" ADD CONSTRAINT sync_counts_valid CHECK (published>=0 AND imported>=0 AND skipped>=0 AND failed>=0);
ALTER TABLE "MarketplaceSyncRun" ADD CONSTRAINT sync_scope_valid CHECK (scope IN ('ALL','CATALOG','ORDERS'));
