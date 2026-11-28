import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, TicketStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { enumValue, ListQuery } from "../../common";
import { settings } from "../../config";
import { slaHours } from "../../domain";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
} from "../../infrastructure";
import { TicketDto, TicketUpdateDto } from "./support.dto";

export function verifiedType(buffer: Buffer): string | undefined {
  if (
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "image/png";
  if (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255)
    return "image/jpeg";
  if (buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
}

@Injectable()
export class SupportService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async list(q: ListQuery) {
    const where: Prisma.TicketWhereInput = {
      status: enumValue(q.status, Object.values(TicketStatus)),
      ...(q.q
        ? {
            OR: [
              { subject: { contains: q.q, mode: "insensitive" } },
              { number: { contains: q.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.ticket.findMany({
        where,
        include: { customer: true, _count: { select: { attachments: true } } },
        orderBy: { slaDueAt: "asc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.ticket.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async detail(id: string) {
    const ticket = await this.db.ticket.findUnique({
      where: { id },
      include: {
        customer: true,
        attachments: {
          select: {
            id: true,
            filename: true,
            size: true,
            mimeType: true,
            createdAt: true,
          },
        },
      },
    });
    if (!ticket) throw new NotFoundException("Ticket not found");
    return ticket;
  }
  async create(dto: TicketDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const t = await tx.ticket.create({
        data: {
          ...dto,
          number: "CS-" + randomUUID().slice(0, 6).toUpperCase(),
          slaDueAt: new Date(Date.now() + slaHours(dto.priority) * 3600000),
        },
      });
      await audit(tx, actor, "Opened support ticket", "ticket", t.id, {
        number: t.number,
      });
      return t;
    });
    await this.cache.invalidate();
    return result;
  }
  async update(id: string, dto: TicketUpdateDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const t = await tx.ticket.update({
        where: { id },
        data: {
          status: dto.status,
          resolvedAt: dto.status === "RESOLVED" ? new Date() : null,
        },
      });
      await audit(tx, actor, "Updated support ticket", "ticket", id, {
        status: dto.status,
      });
      return t;
    });
    await this.cache.invalidate();
    return result;
  }
  async attach(id: string, file: Express.Multer.File, actor: Actor) {
    if (!file) throw new BadRequestException("Choose a PNG, JPEG or PDF file");
    const mimeType = verifiedType(file.buffer);
    if (!mimeType || mimeType !== file.mimetype)
      throw new BadRequestException("File content must match PNG, JPEG or PDF");
    await this.detail(id);
    const storageKey = randomUUID();
    await mkdir(settings.uploads, { recursive: true });
    const path = join(settings.uploads, storageKey);
    await writeFile(path, file.buffer, { flag: "wx", mode: 0o600 });
    try {
      const attachment = await this.db.$transaction(async (tx) => {
        const result = await tx.attachment.create({
          data: {
            ticketId: id,
            filename: file.originalname
              .replace(/[^a-zA-Z0-9_. -]/g, "_")
              .slice(0, 150),
            storageKey,
            mimeType,
            size: file.size,
          },
        });
        await audit(tx, actor, "Attached support file", "ticket", id, {
          filename: result.filename,
        });
        return { id: result.id, filename: result.filename, size: result.size };
      });
      await this.cache.invalidate();
      return attachment;
    } catch (error) {
      await unlink(path).catch(() => {});
      throw error;
    }
  }
}
