import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Response } from "express";
import { AuthRequest, Public } from "../../common";
import { Database } from "../../infrastructure";
import { LoginDto } from "./auth.dto";
import { AuthService } from "./auth.service";

@ApiTags("Authentication & sessions")
@Controller("auth")
export class AuthController {
  constructor(
    private auth: AuthService,
    private db: Database,
  ) {}
  @Public() @Post("login") login(
    @Body() dto: LoginDto,
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.login(dto, req, res);
  }
  @Public() @Post("refresh") refresh(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.refresh(req, res);
  }
  @Get("me") me(@Req() req: AuthRequest) {
    return this.db.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, name: true, email: true, role: true },
    });
  }
  @Post("logout") logout(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.logout(req.user, res);
  }
  @Get("sessions") sessions(@Req() req: AuthRequest) {
    return this.db.session.findMany({
      where: {
        userId: req.user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }
  @Delete("sessions/:id") async revoke(
    @Param("id", ParseUUIDPipe) id: string,
    @Req() req: AuthRequest,
  ) {
    await this.db.session.updateMany({
      where: { id, userId: req.user.id },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }
}
