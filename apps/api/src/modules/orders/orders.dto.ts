import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { OrderStatus } from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

export class OrderItemDto {
  @ApiProperty() @IsUUID() stockId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(10000) quantity!: number;
}

export class OrderDto {
  @ApiProperty() @IsUUID() customerId!: string;
  @ApiProperty() @IsUUID() marketplaceId!: string;
  @ApiProperty({ type: [OrderItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @Type(() => OrderItemDto)
  @ValidateNested({ each: true })
  items!: OrderItemDto[];
}

export class StatusDto {
  @ApiProperty({ enum: OrderStatus }) @IsEnum(OrderStatus) status!: OrderStatus;
  @ApiProperty() @IsInt() @Min(0) version!: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
