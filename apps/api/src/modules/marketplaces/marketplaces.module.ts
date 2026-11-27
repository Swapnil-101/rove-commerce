import { Module } from "@nestjs/common";
import { MarketplaceController } from "./marketplaces.controller";
import { MarketplaceService } from "./marketplaces.service";
import { MarketplaceSyncService } from "./marketplaces.sync";
import { OrdersModule } from "../orders";

@Module({
  imports: [OrdersModule],
  providers: [MarketplaceService, MarketplaceSyncService],
  exports: [MarketplaceSyncService],
  controllers: [MarketplaceController],
})
export class MarketplacesModule {}
