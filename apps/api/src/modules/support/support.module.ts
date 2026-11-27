import { Module } from "@nestjs/common";
import { CustomersController, SupportController } from "./support.controller";
import { SupportService } from "./support.service";

@Module({
  providers: [SupportService],
  controllers: [SupportController, CustomersController],
})
export class SupportModule {}
