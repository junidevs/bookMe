# syntax=docker/dockerfile:1.10
# One Dockerfile for every image of bookMe. `docker buildx bake -f infra/docker/docker-bake.hcl`
# builds them all on one shared dependency layer; each target only copies its own output.

ARG NODE_IMAGE=node:26.15.0-slim@sha256:d1bc497dd8ceb2b022365a924f667bca16d1cfe64079911ede70f426a8346818
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e

# ---- shared: pnpm, dependencies, one build of the whole workspace ----
# These stages run on the builder's own CPU ($BUILDPLATFORM), also when the images are for another
# one (e.g. linux/arm64 for Graviton): their output is JavaScript, the same for every CPU. Native
# modules that would only fit the builder's CPU are removed, and the build fails if any is left.

FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS pnpm
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    pnpm_config_store_dir=/pnpm/store \
    HUSKY=0 \
    CI=1 \
    NEXT_TELEMETRY_DISABLED=1 \
    NUXT_TELEMETRY_DISABLED=1 \
    NG_CLI_ANALYTICS=false \
    TURBO_TELEMETRY_DISABLED=1
RUN npm install --global --no-fund --no-audit pnpm@11.28.5
WORKDIR /repo

FROM pnpm AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN --mount=type=cache,id=bookme-pnpm,target=/pnpm/store pnpm fetch

FROM deps AS build
COPY . .
RUN --mount=type=cache,id=bookme-pnpm,target=/pnpm/store \
    pnpm install --offline --frozen-lockfile
RUN pnpm exec turbo run build
RUN pnpm --filter @bookme/api deploy --prod --legacy /out/api \
 && pnpm --filter @bookme/dev-idp deploy --prod --legacy /out/dev-idp \
 && (cd /out/dev-idp && mkdir workspace \
     # Node strips types only outside node_modules: workspace packages (TypeScript sources) move
     # out and stay reachable through symlinks, which Node resolves to the real path.
     && for p in node_modules/.pnpm/@bookme+*/node_modules/@bookme/*; do \
          n=$(basename "$p"); mv "$p" "workspace/$n"; ln -s "/app/workspace/$n" "$p"; \
        done) \
 && cp -r apps/web/.next/standalone /out/web \
 && cp -r apps/web/.next/static /out/web/apps/web/.next/static \
 && if [ -d apps/web/public ]; then cp -r apps/web/public /out/web/apps/web/public; fi
# Never loaded at run time: rollup and oxc come with Sentry's build plugins, sharp with Next's
# image optimisation (turned off). Any other native module stops the build here.
RUN rm -rf /out/api/node_modules/.pnpm/@rollup+rollup-linux-* \
           /out/api/node_modules/.pnpm/@oxc-parser+binding-linux-* \
           /out/web/node_modules/.pnpm/@img+sharp-* \
 && native=$(find /out -name '*.node') \
 && if [ -n "$native" ]; then echo "Native modules would not match the target CPU:"; echo "$native"; exit 1; fi

# ---- Node services ----

FROM ${NODE_IMAGE} AS node-base
ENV NODE_ENV=production
# Debian security fixes can land before the pinned Node image is rebuilt; Trivy fails the build
# on HIGH ones that already have a fix.
RUN apt-get update \
 && apt-get upgrade -y --no-install-recommends \
 && rm -rf /var/lib/apt/lists/*
# Services never install packages at run time: no npm, so its dependencies are not shipped either.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
WORKDIR /app
USER 1000:1000

FROM node-base AS api
COPY --from=build --chown=0:0 /out/api /app
EXPOSE 3000
CMD ["node", "dist/main.js"]

FROM node-base AS dev-idp
COPY --from=build --chown=0:0 /out/dev-idp /app
EXPOSE 4000
CMD ["node", "src/main.ts"]

FROM node-base AS web
COPY --from=build --chown=0:0 /out/web /app
ENV HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000
CMD ["node", "apps/web/server.js"]

# ---- static files in nginx ----

FROM ${NGINX_IMAGE} AS static
# Same as node-base: Alpine fixes can land before the pinned nginx image is rebuilt.
USER root
RUN apk upgrade --no-cache
USER 101
COPY infra/docker/nginx/nginx.conf /etc/nginx/nginx.conf
COPY infra/docker/nginx/security.conf /etc/nginx/security.conf
EXPOSE 8080
# Straight to nginx: the image's entrypoint scripts would write into a read-only filesystem.
ENTRYPOINT []
CMD ["nginx", "-g", "daemon off;"]

FROM static AS panel
COPY infra/docker/nginx/panel.conf /etc/nginx/site.conf
COPY --from=build /repo/apps/panel/.output/csp.conf /etc/nginx/csp.conf
COPY --from=build /repo/apps/panel/.output/public /usr/share/nginx/html/panel

FROM static AS embed
COPY infra/docker/nginx/embed.conf /etc/nginx/site.conf
COPY infra/docker/nginx/embed-origin.conf /etc/nginx/embed/origin.conf
COPY examples/embed /usr/share/nginx/html

# One micro-frontend: bake passes SOURCE, e.g. modules/calendar or packages/ui.
FROM static AS module
ARG SOURCE
COPY infra/docker/nginx/module.conf /etc/nginx/site.conf
COPY --from=build /repo/${SOURCE}/dist/mfe /usr/share/nginx/html/mfe
