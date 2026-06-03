# syntax=docker/dockerfile:1

FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn ./.yarn
RUN yarn install --immutable

FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
COPY public ./public
RUN yarn build

FROM deps AS ci
COPY . .
# Default command is overridden by docker-compose for the ci service.
CMD ["sh", "-c", "yarn build && yarn test --passWithNoTests"]

FROM base AS production
ENV NODE_ENV=production
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
COPY .yarn ./.yarn
RUN yarn install --immutable
COPY --from=build /app/dist ./dist
COPY public ./public
EXPOSE 3000
USER node
CMD ["node", "dist/src/main.js"]
