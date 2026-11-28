import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, ProductStatus } from "@prisma/client";
import { enumValue, ListQuery } from "../../common";
import {
  Actor,
  audit,
  Cache,
  Database,
  pageResult,
} from "../../infrastructure";
import {
  MediaDto,
  PriceDto,
  ProductDto,
  ProductUpdateDto,
} from "./products.dto";

@Injectable()
export class ProductService {
  constructor(
    private db: Database,
    private cache: Cache,
  ) {}
  async list(q: ListQuery) {
    const where: Prisma.ProductWhereInput = {
      status: enumValue(q.status, Object.values(ProductStatus)),
      ...(q.q
        ? {
            OR: [
              { name: { contains: q.q, mode: "insensitive" } },
              {
                variants: {
                  some: { sku: { contains: q.q, mode: "insensitive" } },
                },
              },
            ],
          }
        : {}),
    };
    const [items, total] = await this.db.$transaction([
      this.db.product.findMany({
        where,
        include: {
          category: true,
          media: true,
          variants: { include: { stocks: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.db.product.count({ where }),
    ]);
    return pageResult(items, total, q.page, q.limit);
  }
  async detail(id: string) {
    const product = await this.db.product.findUnique({
      where: { id },
      include: {
        category: true,
        media: true,
        variants: {
          include: {
            stocks: { include: { warehouse: true } },
            listings: { include: { marketplace: true } },
          },
        },
      },
    });
    if (!product) throw new NotFoundException("Product not found");
    return product;
  }
  async create(dto: ProductDto, actor: Actor) {
    const product = await this.db.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          ...dto,
          variants: {
            create: dto.variants.map((v) => ({
              ...v,
              attributes: v.attributes as Prisma.InputJsonValue,
            })),
          },
          media: { create: dto.media || [] },
        },
      });
      await audit(tx, actor, "Created product", "product", product.id, {
        name: product.name,
      });
      return product;
    });
    await this.cache.invalidate();
    return product;
  }
  async update(id: string, dto: ProductUpdateDto, actor: Actor) {
    const product = await this.db.$transaction(async (tx) => {
      const p = await tx.product.update({ where: { id }, data: dto });
      await audit(tx, actor, "Updated product", "product", id, { ...dto });
      return p;
    });
    await this.cache.invalidate();
    return product;
  }
  async price(id: string, dto: PriceDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const variant = await tx.variant.update({ where: { id }, data: dto });
      await audit(tx, actor, "Changed base price", "variant", id, {
        priceCents: dto.priceCents,
      });
      return variant;
    });
    await this.cache.invalidate();
    return result;
  }
  async media(id: string, dto: MediaDto, actor: Actor) {
    const result = await this.db.$transaction(async (tx) => {
      const count = await tx.media.count({ where: { productId: id } });
      if (count >= 10)
        throw new BadRequestException("Maximum 10 media per product");
      const item = await tx.media.create({ data: { ...dto, productId: id } });
      await audit(tx, actor, "Added product media", "product", id);
      return item;
    });
    await this.cache.invalidate();
    return result;
  }
}
