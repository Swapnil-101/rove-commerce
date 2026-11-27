import { Module, ValidationPipe } from "@nestjs/common";
import { APP_GUARD, NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import { json } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { RedisStore } from "rate-limit-redis";
import "reflect-metadata";
import { AccessGuard, AuthRequest, Errors } from "./common";
import "./config";
import { settings } from "./config";
import { Cache, InfrastructureModule } from "./infrastructure";
import { AuthModule } from "./modules/auth";
import { InventoryModule } from "./modules/inventory";
import { JobsModule } from "./modules/jobs";
import { MarketplacesModule } from "./modules/marketplaces";
import { OperationsModule } from "./modules/operations";
import { OrdersModule } from "./modules/orders";
import { ProductsModule } from "./modules/products";
import { SupportModule } from "./modules/support";

@Module({
  imports: [
    InfrastructureModule,
    AuthModule,
    ProductsModule,
    InventoryModule,
    OrdersModule,
    MarketplacesModule,
    SupportModule,
    OperationsModule,
    JobsModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: AccessGuard }],
})
class AppModule {}
async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix("api");
  app.enableShutdownHooks();
  const express = app.getHttpAdapter().getInstance();
  express.disable("x-powered-by");
  // Deploy behind one trusted reverse proxy; do not trust arbitrary X-Forwarded-For.
  if (process.env.TRUST_PROXY === "1") express.set("trust proxy", 1);
  app.use(helmet());
  app.use(json({ limit: "256kb" }));
  app.use(cookieParser());
  const origins = settings.origin.split(",").map((s) => s.trim());
  if (!settings.production) origins.push("http://127.0.0.1:3000");
  app.enableCors({ origin: origins, credentials: true });
  app.use(
    (
      req: AuthRequest,
      res: import("express").Response,
      next: import("express").NextFunction,
    ) => {
      req.requestId = randomUUID();
      res.setHeader("X-Request-Id", req.requestId);
      res.setHeader("Cache-Control", "no-store");
      const started = Date.now();
      res.on("finish", () =>
        console.log(
          JSON.stringify({
            level: "info",
            requestId: req.requestId,
            method: req.method,
            path: req.path,
            status: res.statusCode,
            ms: Date.now() - started,
          }),
        ),
      );
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
        const origin = req.headers.origin;
        if (
          (origin && !origins.includes(origin)) ||
          req.headers["sec-fetch-site"] === "cross-site" ||
          (!origin && (req.cookies?.rove_access || req.cookies?.rove_refresh))
        )
          return res
            .status(403)
            .json({ message: "Request origin is not allowed" });
        if (!req.is("application/json") && !req.is("multipart/form-data"))
          return res
            .status(415)
            .json({ message: "Use application/json or multipart/form-data" });
      }
      next();
    },
  );
  const cache = app.get(Cache);
  if (!settings.localWithoutRedis) await cache.redis.connect();
  const makeStore = (prefix: string) =>
    settings.localWithoutRedis
      ? undefined
      : new RedisStore({
          prefix,
          sendCommand: (...args: string[]) =>
            cache.redis.call(args[0], ...args.slice(1)) as Promise<any>,
        });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 300,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      store: makeStore(`${settings.namespace}:limit:api:`),
      passOnStoreError: true,
      skip: (req) => req.path === "/health",
      message: { message: "Too many requests. Please try again shortly." },
    }),
  );
  app.use(
    "/api/auth/login",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 20,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      store: makeStore(`${settings.namespace}:limit:login:`),
      passOnStoreError: false,
      message: { message: "Too many login attempts. Please try again later." },
    }),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );
  app.useGlobalFilters(new Errors());
  const docs = new DocumentBuilder()
    .setTitle("ROVE Commerce Operations API")
    .setDescription(
      "Single-merchant commerce operations. Prices are integer USD cents. All marketplace adapters are explicit mocks. Authenticate using /auth/login (HttpOnly cookies) or a bearer access token. Cookie mutations require an allowed Origin.",
    )
    .setVersion("1.0")
    .addCookieAuth("rove_access")
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, docs);
  document.security = [{ cookie: [] }, { bearer: [] }];
  for (const path of ["/api/auth/login", "/api/auth/refresh", "/api/health"]) {
    const item = document.paths[path];
    if (item?.get) item.get.security = [];
    if (item?.post) item.post.security = [];
  }
  SwaggerModule.setup("api/docs", app, document, {
    jsonDocumentUrl: "api/openapi.json",
    swaggerOptions: { withCredentials: true },
  });
  await app.listen(
    settings.port,
    settings.production ? "0.0.0.0" : "127.0.0.1",
  );
  console.log(`ROVE API listening on http://localhost:${settings.port}/api`);
}
void bootstrap();
