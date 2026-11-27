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
import { Database } from "../../infrastructure";
import {
  MediaDto,
  PriceDto,
  ProductDto,
  ProductUpdateDto,
} from "./products.dto";
import { ProductService } from "./products.service";

@ApiTags("Products")
@Controller("products")
export class ProductsController {
  constructor(
    private service: ProductService,
    private db: Database,
  ) {}
  @Get() list(@Query() q: ListQuery) {
    return this.service.list(q);
  }
  @Get("categories") categories() {
    return this.db.category.findMany({ orderBy: { name: "asc" } });
  }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Post() @Roles(...WRITE_ROLES) create(
    @Body() dto: ProductDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.create(dto, req.user);
  }
  @Patch(":id") @Roles(...WRITE_ROLES) update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: ProductUpdateDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.update(id, dto, req.user);
  }
  @Patch("variants/:id/price") @Roles(...WRITE_ROLES) price(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: PriceDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.price(id, dto, req.user);
  }
  @Post(":id/media") @Roles(...WRITE_ROLES) media(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: MediaDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.media(id, dto, req.user);
  }
}
