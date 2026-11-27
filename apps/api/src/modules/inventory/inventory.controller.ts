import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthRequest, ListQuery, Roles, WRITE_ROLES } from "../../common";
import { Database } from "../../infrastructure";
import { AdjustmentDto, StockDto, TransferDto } from "./inventory.dto";
import { InventoryService } from "./inventory.service";

@ApiTags("Inventory")
@Controller("inventory")
export class InventoryController {
  constructor(
    private service: InventoryService,
    private db: Database,
  ) {}
  @Get() list(@Query() q: ListQuery) {
    return this.service.list(q);
  }
  @Get("warehouses") warehouses() {
    return this.db.warehouse.findMany({ orderBy: { name: "asc" } });
  }
  @Get(":id/movements") movements(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.db.inventoryMovement.findMany({
      where: { stockId: id },
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    });
  }
  @Post() @Roles(...WRITE_ROLES) create(
    @Body() dto: StockDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.create(dto, req.user);
  }
  @Post(":id/adjust") @Roles(...WRITE_ROLES) adjust(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: AdjustmentDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.adjust(id, dto, req.user);
  }
  @Post("transfer") @Roles(...WRITE_ROLES) transfer(
    @Body() dto: TransferDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.transfer(dto, req.user);
  }
}
