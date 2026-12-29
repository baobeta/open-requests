FROM node:24.24.0-bookworm-slim AS node

FROM ghcr.io/voidzero-dev/vite-plus:1.12.0 AS manifests
WORKDIR /app
COPY --chown=vp:vp . .
RUN find . -mindepth 1 \( -type f ! -name package.json ! -name 'pnpm-*.yaml' ! -name .node-version -o -type d -empty \) -delete

FROM ghcr.io/voidzero-dev/vite-plus:1.12.0 AS toolchain
WORKDIR /app
COPY --chown=vp:vp --from=manifests /app/package.json /app/.node-version ./
RUN vp env install

FROM toolchain AS page
COPY --chown=vp:vp --from=manifests /app .
RUN vp install --frozen-lockfile --ignore-scripts --filter . --filter '@open-requests/web...'
COPY --chown=vp:vp . .
RUN vp run @open-requests/web#build

FROM toolchain AS dependencies
COPY --chown=vp:vp --from=manifests /app .
RUN vp install --frozen-lockfile --ignore-scripts --prod --filter '@open-requests/server...' --filter '@open-requests/worker...'
RUN rm -r apps/cli apps/mcp apps/operations apps/web packages/agent tooling

FROM debian:bookworm-20261218-slim AS sources
WORKDIR /app
COPY apps/server apps/server
COPY apps/worker apps/worker
COPY packages packages
RUN rm -r packages/agent
RUN find . -type f \( -name 'fake*.ts' -o -name 'test[A-Z]*.ts' -o -name '*Tests.ts' -o -name 'signInTrial*.ts' -o -name 'trial*.ts' \) -delete

FROM debian:bookworm-20261218-slim AS programs
WORKDIR /app
ENV NODE_ENV=production
COPY --from=node /usr/local/bin/node /usr/local/bin/node
RUN node --version
COPY --from=dependencies /app .
COPY --from=sources /app .
USER 10001:10001
ENTRYPOINT ["node"]

FROM programs AS invented-google
COPY packages/gmail/src/fakeGoogle.ts packages/gmail/src/fakeMailbox.ts packages/gmail/src/
COPY apps/server/src/trialGoogle.ts apps/server/src/trialGoogleCommand.ts apps/server/src/
ENV LISTEN_ADDRESS=0.0.0.0
EXPOSE 8090
CMD ["apps/server/src/trialGoogleCommand.ts"]

FROM programs AS worker
CMD ["apps/worker/src/workerCommand.ts"]

FROM programs AS server
COPY --from=page /app/apps/web/dist apps/web/dist
ENV LISTEN_ADDRESS=0.0.0.0
EXPOSE 4310
CMD ["apps/server/src/startCommand.ts", "--mailbox", "gmail", "--needs-server"]
