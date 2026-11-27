import { Module } from "@nestjs/common";
import { OrdersModule } from "../orders";
import { JobWorker } from "./jobs.service";

@Module({ imports: [OrdersModule], providers: [JobWorker] })
export class JobsModule {}
