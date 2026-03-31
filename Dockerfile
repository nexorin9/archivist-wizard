# 归档完整性逆向推断引擎 - Docker 构建文件
# 多阶段构建：减小最终镜像体积

# ============ 阶段1：构建阶段 ============
FROM node:18-slim AS builder

WORKDIR /app

# 复制 package 文件
COPY package.json package-lock.json* ./

# 安装依赖（包含 devDependencies 用于构建）
RUN npm ci

# 复制源码
COPY tsconfig.json ./
COPY src/ ./src/
COPY data/ ./data/
COPY templates/ ./templates/

# 构建 TypeScript
RUN npm run build

# ============ 阶段2：生产阶段 ============
FROM node:18-slim AS production

WORKDIR /app

# 创建非 root 用户提高安全性
RUN groupadd -r archivist && useradd -r -g archivist archivist

# 复制 package 文件
COPY package.json package-lock.json* ./

# 仅安装生产依赖
RUN npm ci --only=production && npm cache clean --force

# 复制构建产物
COPY --from=builder /app/dist ./dist

# 复制示例数据（供演示用）
COPY --from=builder /app/data ./data

# 复制 templates
COPY --from=builder /app/templates ./templates

# 复制 .env.example 作为默认配置模板
COPY .env.example ./

# 创建 logs 目录（容器内使用）
RUN mkdir -p /app/logs && chown -R archivist:archivist /app

# 切换到非 root 用户
USER archivist

# 设置环境变量默认值
ENV NODE_ENV=production
ENV LOG_LEVEL=info
ENV DEFAULT_MAPPING_PATH=data/default-mapping.json

# 暴露默认端口（CLI工具通常不需要，但保留以便扩展）
EXPOSE 3000

# 默认入口点
ENTRYPOINT ["node", "dist/cli.js"]

# 默认命令显示帮助
CMD ["--help"]