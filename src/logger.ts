/**
 * 日志模块
 * 提供结构化日志输出，支持多级别日志、环境变量配置和文件输出
 */

import { appendFileSync, existsSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';

/**
 * 日志级别枚举
 * 按优先级排序：DEBUG < INFO < WARN < ERROR
 */
export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3
}

/**
 * 获取日志级别对应的显示字符串
 */
function getLevelString(level: LogLevel): string {
  switch (level) {
    case LogLevel.DEBUG:
      return 'DEBUG';
    case LogLevel.INFO:
      return 'INFO';
    case LogLevel.WARN:
      return 'WARN';
    case LogLevel.ERROR:
      return 'ERROR';
    default:
      return 'UNKNOWN';
  }
}

/**
 * 解析环境变量中的日志级别字符串
 */
function parseLogLevel(levelStr: string | undefined): LogLevel {
  if (!levelStr) {
    return LogLevel.INFO; // 默认 INFO
  }
  const upper = levelStr.toUpperCase();
  switch (upper) {
    case 'DEBUG':
      return LogLevel.DEBUG;
    case 'INFO':
      return LogLevel.INFO;
    case 'WARN':
    case 'WARNING':
      return LogLevel.WARN;
    case 'ERROR':
      return LogLevel.ERROR;
    default:
      return LogLevel.INFO;
  }
}

/**
 * Logger 类
 * 提供结构化日志输出能力
 */
export class Logger {
  private level: LogLevel;
  private logFilePath: string | null;
  private static instance: Logger | null = null;

  /**
   * 私有构造函数（单例模式）
   */
  private constructor() {
    // 从环境变量读取日志级别，默认 INFO
    this.level = parseLogLevel(process.env.LOG_LEVEL);

    // 从环境变量读取日志文件路径（可选）
    const logFileEnv = process.env.LOG_FILE_PATH;
    this.logFilePath = logFileEnv ? resolve(logFileEnv) : null;

    // 如果需要写入文件，确保目录存在
    if (this.logFilePath) {
      this.ensureLogDirectory();
    }
  }

  /**
   * 获取 Logger 单例实例
   */
  static getInstance(): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger();
    }
    return Logger.instance;
  }

  /**
   * 确保日志目录存在
   */
  private ensureLogDirectory(): void {
    if (this.logFilePath) {
      const dir = dirname(this.logFilePath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
    }
  }

  /**
   * 设置日志级别
   */
  setLevel(level: LogLevel): void {
    this.level = level;
  }

  /**
   * 获取当前日志级别
   */
  getLevel(): LogLevel {
    return this.level;
  }

  /**
   * 获取日志级别字符串
   */
  getLevelString(): string {
    return getLevelString(this.level);
  }

  /**
   * 格式化日志消息
   * 格式：[LEVEL] [HH:mm:ss] message
   */
  private formatMessage(level: LogLevel, message: string): string {
    const now = new Date();
    const timeStr = now.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    });
    return `[${getLevelString(level)}] [${timeStr}] ${message}`;
  }

  /**
   * 写入日志到文件和/或控制台
   */
  private write(level: LogLevel, message: string, ...args: unknown[]): void {
    // 如果消息包含格式化参数，先格式化消息
    let formattedMessage = message;
    if (args.length > 0) {
      try {
        formattedMessage = args.length === 1
          ? this.formatValue(args[0])
          : `${message} ${args.map(a => this.formatValue(a)).join(' ')}`;
      } catch {
        formattedMessage = `${message} ${args.map(a => String(a)).join(' ')}`;
      }
    }

    const logLine = this.formatMessage(level, formattedMessage);

    // 输出到控制台
    switch (level) {
      case LogLevel.DEBUG:
        console.debug(logLine);
        break;
      case LogLevel.INFO:
        console.info(logLine);
        break;
      case LogLevel.WARN:
        console.warn(logLine);
        break;
      case LogLevel.ERROR:
        console.error(logLine);
        break;
    }

    // 输出到文件（如果配置了）
    if (this.logFilePath && level >= this.level) {
      try {
        appendFileSync(this.logFilePath, logLine + '\n', 'utf-8');
      } catch (err) {
        // 文件写入失败不影响主流程
        console.error(`[ERROR] [${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] 写入日志文件失败: ${this.logFilePath}`, err);
      }
    }
  }

  /**
   * 格式化值为字符串
   */
  private formatValue(value: unknown): string {
    if (value === null) {
      return 'null';
    }
    if (value === undefined) {
      return 'undefined';
    }
    if (typeof value === 'string') {
      return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (value instanceof Error) {
      return `${value.message}\n${value.stack}`;
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  /**
   * DEBUG 级别日志
   */
  debug(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.DEBUG) {
      this.write(LogLevel.DEBUG, message, ...args);
    }
  }

  /**
   * INFO 级别日志
   */
  info(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.INFO) {
      this.write(LogLevel.INFO, message, ...args);
    }
  }

  /**
   * WARN 级别日志
   */
  warn(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.WARN) {
      this.write(LogLevel.WARN, message, ...args);
    }
  }

  /**
   * ERROR 级别日志
   */
  error(message: string, ...args: unknown[]): void {
    if (this.level <= LogLevel.ERROR) {
      this.write(LogLevel.ERROR, message, ...args);
    }
  }

  /**
   * 检查是否启用了指定级别
   */
  isLevelEnabled(level: LogLevel): boolean {
    return this.level <= level;
  }
}

/**
 * 获取默认 Logger 实例（便捷函数）
 */
export function getLogger(): Logger {
  return Logger.getInstance();
}

/**
 * 直接使用的便捷日志函数
 */
export const log = {
  debug: (message: string, ...args: unknown[]) => getLogger().debug(message, ...args),
  info: (message: string, ...args: unknown[]) => getLogger().info(message, ...args),
  warn: (message: string, ...args: unknown[]) => getLogger().warn(message, ...args),
  error: (message: string, ...args: unknown[]) => getLogger().error(message, ...args)
};
