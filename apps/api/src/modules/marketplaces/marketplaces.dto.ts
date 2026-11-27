import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from "class-validator";
import { MarketplacePermission } from "@prisma/client";
export class SyncDto {
  @ApiPropertyOptional({ enum: ["ALL", "CATALOG", "ORDERS"], default: "ALL" })
  @IsOptional()
  @IsIn(["ALL", "CATALOG", "ORDERS"])
  scope?: "ALL" | "CATALOG" | "ORDERS";
}
export class ConnectionDto {
  @ApiProperty({ enum: ["CONNECTED", "DISCONNECTED"] })
  @IsIn(["CONNECTED", "DISCONNECTED"])
  connectionStatus!: "CONNECTED" | "DISCONNECTED";
  @ApiProperty({ enum: MarketplacePermission, isArray: true })
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsEnum(MarketplacePermission, { each: true })
  permissions!: MarketplacePermission[];
}
export class OverrideDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100000000)
  priceOverrideCents?: number | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000000)
  inventoryOverride?: number | null;
}
