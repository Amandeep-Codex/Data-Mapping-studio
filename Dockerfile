FROM node:26-bookworm-slim AS build
WORKDIR /studio
COPY package.json ./
RUN npm install --omit=dev --ignore-scripts
COPY . .
RUN npm run build
FROM node:26-bookworm-slim
WORKDIR /studio
COPY --from=build /studio/node_modules ./node_modules
COPY --from=build /studio/dist ./
RUN mkdir data && chown node:node data
USER node
EXPOSE 4317
CMD ["node","server.js"]
