import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { compare } from "bcryptjs";
import { Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { AuthRequest } from "../../common";
import { settings } from "../../config";
import { Actor, Database } from "../../infrastructure";
import { LoginDto } from "./auth.dto";

export const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export const cookieOptions = {
  httpOnly: true,
  secure: settings.production,
  sameSite: "lax" as const,
  path: "/",
};

@Injectable()
export class AuthService {
  constructor(
    private db: Database,
    private jwt: JwtService,
  ) {}
  async login(dto: LoginDto, req: AuthRequest, res: Response) {
    const user = await this.db.user.findUnique({
      where: { email: dto.email.toLowerCase() },
    });
    const valid = await compare(
      dto.password,
      user?.passwordHash ||
        "$2b$12$vJ3K0bOHEqRVFY3rxC8e1.jWLCGbTs/6S2o6pF5eO0FJQFjY6JrMe",
    );
    if (!user || !user.active || !valid)
      throw new UnauthorizedException("Email or password is incorrect");
    const session = await this.db.session.create({
      data: {
        userId: user.id,
        userAgent: (req.headers["user-agent"] || "Unknown").slice(0, 300),
        ip: req.ip || "unknown",
        expiresAt: new Date(Date.now() + settings.refreshDays * 86400000),
      },
    });
    await this.issue(user.id, session.id, res);
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  }
  private async issue(userId: string, sessionId: string, res: Response) {
    const refresh = randomBytes(48).toString("base64url");
    await this.db.refreshToken.create({
      data: {
        sessionId,
        digest: digest(refresh),
        expiresAt: new Date(Date.now() + settings.refreshDays * 86400000),
      },
    });
    await this.setCookies(userId, sessionId, refresh, res);
  }
  private async setCookies(
    userId: string,
    sessionId: string,
    refresh: string,
    res: Response,
  ) {
    const access = await this.jwt.signAsync(
      { sub: userId, sid: sessionId },
      {
        secret: settings.secret,
        algorithm: "HS256",
        expiresIn: settings.accessSeconds,
        issuer: "rove-api",
        audience: "rove-console",
      },
    );
    res.cookie("rove_access", access, {
      ...cookieOptions,
      maxAge: settings.accessSeconds * 1000,
    });
    res.cookie("rove_refresh", refresh, {
      ...cookieOptions,
      path: "/api/auth",
      maxAge: settings.refreshDays * 86400000,
    });
    res.setHeader("Cache-Control", "no-store");
  }
  async refresh(req: AuthRequest, res: Response) {
    const raw = req.cookies?.rove_refresh;
    if (typeof raw !== "string")
      throw new UnauthorizedException("Please sign in again");
    const token = await this.db.refreshToken.findUnique({
      where: { digest: digest(raw) },
      include: { session: { include: { user: true } } },
    });
    if (
      !token ||
      token.expiresAt < new Date() ||
      token.session.expiresAt < new Date() ||
      token.session.revokedAt ||
      !token.session.user.active
    )
      throw new UnauthorizedException("Please sign in again");
    const next = randomBytes(48).toString("base64url");
    const rotated = await this.db.$transaction(async (tx) => {
      const consumed = await tx.refreshToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (!consumed.count) return false;
      await tx.refreshToken.create({
        data: {
          sessionId: token.sessionId,
          digest: digest(next),
          expiresAt: token.session.expiresAt,
        },
      });
      return true;
    });
    if (!rotated) {
      await this.db.session.update({
        where: { id: token.sessionId },
        data: { revokedAt: new Date() },
      });
      this.clear(res);
      throw new UnauthorizedException(
        "Refresh token reuse detected. Please sign in again.",
      );
    }
    await this.setCookies(token.session.userId, token.sessionId, next, res);
    return { ok: true };
  }
  clear(res: Response) {
    res.clearCookie("rove_access", cookieOptions);
    res.clearCookie("rove_refresh", { ...cookieOptions, path: "/api/auth" });
  }
  async logout(actor: Actor, res: Response) {
    await this.db.session.updateMany({
      where: { id: actor.sessionId, userId: actor.id },
      data: { revokedAt: new Date() },
    });
    this.clear(res);
    return { ok: true };
  }
}
