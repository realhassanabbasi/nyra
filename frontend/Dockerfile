FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG GATEWAY=http://gateway:4000
ENV GATEWAY=$GATEWAY
RUN npm run build && chown -R node .next
USER node
CMD ["npm","start","--","-H","0.0.0.0"]
