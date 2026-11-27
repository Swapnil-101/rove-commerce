import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Priority, TicketStatus } from "@prisma/client";
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from "class-validator";

export class TicketDto {
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(200) subject!: string;
  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(10000)
  description!: string;
  @ApiProperty() @IsUUID() customerId!: string;
  @ApiProperty({ enum: Priority }) @IsEnum(Priority) priority: Priority =
    "NORMAL";
}

export class TicketUpdateDto {
  @ApiProperty({ enum: TicketStatus })
  @IsEnum(TicketStatus)
  status!: TicketStatus;
}

export class CustomerDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @ApiProperty() @IsEmail() @MaxLength(254) email!: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(30)
  phone?: string;
}
