import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders";
import { MarketplacesModule } from "../marketplaces";
import { JobWorker } from "./jobs.service";

@Module({ imports: [OrdersModule, MarketplacesModule], providers: [JobWorker] })
export class JobsModule {}
