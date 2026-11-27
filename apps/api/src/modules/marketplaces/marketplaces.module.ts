import { Module } from "@nestjs/common";
import { MarketplaceController } from "./marketplaces.controller";
import { MarketplaceService } from "./marketplaces.service";

@Module({
  providers: [MarketplaceService],
  controllers: [MarketplaceController],
})
export class MarketplacesModule {}
