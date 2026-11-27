import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class LoginDto {
  @ApiProperty({ example: "admin@rove.demo" })
  @IsEmail()
  @MaxLength(254)
  email!: string;
  @ApiProperty() @IsString() @MinLength(8) @MaxLength(128) password!: string;
}
