import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { AuthRequest, ListQuery, Roles, WRITE_ROLES } from "../../common";
import { ConnectionDto, OverrideDto, SyncDto } from "./marketplaces.dto";
import { MarketplaceService } from "./marketplaces.service";

@ApiTags("Marketplaces")
@Controller("marketplaces")
export class MarketplaceController {
  constructor(private service: MarketplaceService) {}
  @Get() list() {
    return this.service.list();
  }
  @Post(":id/sync") @Roles(...WRITE_ROLES) sync(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: SyncDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.sync(id, dto, req.user);
  }
  @Patch(":id/connection") @Roles("ADMIN") connection(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ConnectionDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.connection(id, dto, req.user);
  }
  @Get(":id/mock-orders") orders(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.service.orders(id, q);
  }
  @Post(":id/mock-orders") @Roles(...WRITE_ROLES) simulate(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.simulateOrder(id, req.user);
  }
  @Get(":id/sync-runs") runs(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.service.runs(id, q);
  }
  @Get(":id/listings") listings(
    @Param("id", ParseUUIDPipe) id: string,
    @Query() q: ListQuery,
  ) {
    return this.service.listings(id, q);
  }
  @Patch("listings/:id") @Roles(...WRITE_ROLES) override(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: OverrideDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.override(id, dto, req.user);
  }
}
