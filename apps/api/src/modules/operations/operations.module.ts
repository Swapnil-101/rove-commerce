import { Module } from "@nestjs/common";
import { OperationsController } from "./operations.controller";
import { DashboardService, StreamRegistry } from "./operations.service";

@Module({
  providers: [DashboardService, StreamRegistry],
  controllers: [OperationsController],
})
export class OperationsModule {}
