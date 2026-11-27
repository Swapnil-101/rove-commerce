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
import { OverrideDto } from "./marketplaces.dto";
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
    @Req() req: AuthRequest,
  ) {
    return this.service.sync(id, req.user);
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
