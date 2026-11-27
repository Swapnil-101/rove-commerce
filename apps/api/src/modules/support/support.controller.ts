import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiConsumes, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Response } from "express";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { AuthRequest, ListQuery, Roles, SUPPORT_ROLES } from "../../common";
import { settings } from "../../config";
import { audit, Database, pageResult } from "../../infrastructure";
import { CustomerDto, TicketDto, TicketUpdateDto } from "./support.dto";
import { SupportService } from "./support.service";

@ApiTags("Customer support")
@Controller("support")
export class SupportController {
  constructor(
    private service: SupportService,
    private db: Database,
  ) {}
  @Get() list(@Query() q: ListQuery) {
    return this.service.list(q);
  }
  @Get(":id") detail(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.detail(id);
  }
  @Post() @Roles(...SUPPORT_ROLES) create(
    @Body() dto: TicketDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.create(dto, req.user);
  }
  @Patch(":id") @Roles(...SUPPORT_ROLES) update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: TicketUpdateDto,
    @Req() req: AuthRequest,
  ) {
    return this.service.update(id, dto, req.user);
  }
  @Post(":id/attachments")
  @Roles(...SUPPORT_ROLES)
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(
    FileInterceptor("file", {
      limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
    }),
  )
  attach(
    @Param("id", ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: AuthRequest,
  ) {
    return this.service.attach(id, file, req.user);
  }
  @Get("attachments/:id") async download(
    @Param("id", ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const file = await this.db.attachment.findUnique({ where: { id } });
    if (!file) throw new NotFoundException("Attachment not found");
    let buffer: Buffer;
    try {
      buffer = await readFile(join(settings.uploads, file.storageKey));
    } catch {
      throw new NotFoundException("Attachment file is unavailable");
    }
    res.setHeader("Content-Type", file.mimeType);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.filename}"`,
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buffer);
  }
}

@ApiTags("Customers")
@Controller("customers")
export class CustomersController {
  constructor(private db: Database) {}
  @Get() async list(@Query() q: ListQuery) {
    const where: Prisma.CustomerWhereInput = q.q
      ? {
          OR: [
            { name: { contains: q.q, mode: "insensitive" } },
            { email: { contains: q.q, mode: "insensitive" } },
          ],
        }
      : {};
    const [items, total] = await this.db.$transaction([
      this.db.customer.findMany({
        where,
        include: { _count: { select: { orders: true, tickets: true } } },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
        orderBy: { name: "asc" },
      }),
      this.db.customer.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  @Post() @Roles(...SUPPORT_ROLES) async create(
    @Body() dto: CustomerDto,
    @Req() req: AuthRequest,
  ) {
    return this.db.$transaction(async (tx) => {
      const c = await tx.customer.create({
        data: { ...dto, email: dto.email.toLowerCase() },
      });
      await audit(tx, req.user, "Created customer", "customer", c.id);
      return c;
    });
  }
}
