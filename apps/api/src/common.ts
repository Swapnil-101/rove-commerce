import {
  ArgumentsHost,
  BadRequestException,
  CanActivate,
  Catch,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Prisma, Role } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { settings } from "./config";
import { Actor, Database } from "./infrastructure";

export type AuthRequest = Request & { user: Actor; requestId: string };
export const Public = () => SetMetadata("public", true);
export const Roles = (...roles: Role[]) => SetMetadata("roles", roles);
export const WRITE_ROLES: Role[] = ["ADMIN", "OPERATIONS"];
export const SUPPORT_ROLES: Role[] = ["ADMIN", "OPERATIONS", "SUPPORT"];

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private jwt: JwtService,
    private db: Database,
  ) {}
  async canActivate(ctx: ExecutionContext) {
    if (
      this.reflector.getAllAndOverride("public", [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    )
      return true;
    const req = ctx.switchToHttp().getRequest<AuthRequest>();
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.slice(7)
      : req.cookies?.rove_access;
    if (!token) throw new UnauthorizedException("Please sign in");
    let payload: { sub: string; sid: string };
    try {
      payload = await this.jwt.verifyAsync(token, {
        secret: settings.secret,
        algorithms: ["HS256"],
        issuer: "rove-api",
        audience: "rove-console",
      });
    } catch {
      throw new UnauthorizedException("Session expired");
    }
    const session = await this.db.session.findUnique({
      where: { id: payload.sid },
      include: { user: true },
    });
    if (
      !session ||
      session.userId !== payload.sub ||
      session.revokedAt ||
      session.expiresAt < new Date() ||
      !session.user.active
    )
      throw new UnauthorizedException("Session is no longer active");
    req.user = {
      id: session.user.id,
      name: session.user.name,
      role: session.user.role,
      sessionId: session.id,
    };
    const required = this.reflector.getAllAndOverride<Role[]>("roles", [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (required && !required.includes(session.user.role))
      throw new ForbiddenException("Your role cannot perform this action");
    return true;
  }
}
export class ListQuery {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;
  @ApiPropertyOptional({ default: 12, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 12;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === "string" ? value.trim() : value))
  q?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  marketplace?: string;
  @ApiPropertyOptional({ enum: ["7", "30", "90"] })
  @IsOptional()
  @IsIn(["7", "30", "90"])
  days?: string;
}
export function enumValue<T extends string>(
  value: string | undefined,
  values: readonly T[],
): T | undefined {
  if (!value) return undefined;
  if (!values.includes(value as T))
    throw new BadRequestException("Invalid status");
  return value as T;
}
@Catch()
export class Errors {
  catch(error: unknown, host: ArgumentsHost) {
    const req = host.switchToHttp().getRequest<AuthRequest>();
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500,
      message: unknown = "An unexpected error occurred";
    if (error instanceof HttpException) {
      status = error.getStatus();
      const detail = error.getResponse();
      message =
        typeof detail === "string"
          ? detail
          : (detail as { message: unknown }).message;
    } else if (error instanceof Prisma.PrismaClientValidationError) {
      status = 400;
      message = "Invalid request fields";
    } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") {
        status = 409;
        message = "A record with this identifier already exists";
      }
      if (["P2003", "P2025"].includes(error.code)) {
        status = 400;
        message = "A referenced record does not exist";
      }
      if (
        error.code === "P2034" ||
        (error.code === "P2010" &&
          /40001|40P01/.test(JSON.stringify(error.meta)))
      ) {
        status = 409;
        message = "Concurrent update; please retry";
      }
      if (error.code === "P2004") {
        status = 409;
        message = "The operation violates a data constraint";
      }
    }
    if (status === 500)
      console.error(
        JSON.stringify({
          level: "error",
          requestId: req.requestId,
          message: error instanceof Error ? error.message : "Unknown error",
        }),
      );
    res.status(status).json({
      statusCode: status,
      message,
      requestId: req.requestId || randomUUID(),
    });
  }
}
