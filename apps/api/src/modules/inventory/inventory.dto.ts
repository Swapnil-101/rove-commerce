import { ApiProperty } from "@nestjs/swagger";
import {
  IsInt,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

export class AdjustmentDto {
  @ApiProperty({
    description: "Signed change; cannot reduce stock below reservations",
  })
  @IsInt()
  @Min(-1000000)
  @Max(1000000)
  quantity!: number;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}

export class TransferDto {
  @ApiProperty() @IsUUID() fromStockId!: string;
  @ApiProperty() @IsUUID() toWarehouseId!: string;
  @ApiProperty() @IsInt() @Min(1) @Max(1000000) quantity!: number;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) reason!: string;
}

export class StockDto {
  @ApiProperty() @IsUUID() warehouseId!: string;
  @ApiProperty() @IsUUID() variantId!: string;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000) onHand!: number;
  @ApiProperty() @IsInt() @Min(0) @Max(1000000) lowStockThreshold = 10;
}
