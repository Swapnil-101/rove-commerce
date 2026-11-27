import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiHeader, ApiTags } from "@nestjs/swagger";
import { AuthRequest, ListQuery, Roles, WRITE_ROLES } from "../../common";
import { OrderDto, StatusDto } from "./orders.dto";
import { OrdersService } from "./orders.service";

@ApiTags("Orders")
@Controller("orders")
export class OrdersController {
  constructor(private service: OrdersService) {}
  @Get() list(@Query() q: ListQuery) {
    return this.service.list(q);
  }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Post()
  @Roles(...WRITE_ROLES)
  @ApiHeader({ name: "Idempotency-Key", required: true })
  create(
    @Body() dto: OrderDto,
    @Headers("idempotency-key") key: string,
    @Req() req: AuthRequest,
  ) {
    return this.service.create(dto, key, req.user);
  }
  @Patch(":id/status") @Roles(...WRITE_ROLES) transition(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: StatusDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.transition(id, dto, req.user);
  }
}
