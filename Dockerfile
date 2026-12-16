FROM node:22-slim
WORKDIR /app

# اول فقط فایل‌های وابستگی تا کش Docker کار کند (postinstall به scripts/ نیاز دارد)
COPY package.json package-lock.json ./
COPY scripts ./scripts
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["npx", "tsx", "server.ts"]
