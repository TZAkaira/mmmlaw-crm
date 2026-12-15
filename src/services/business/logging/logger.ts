/**
 * Logger Service
 * 
 * Centralized logging utility for the application.
 * Supports different log levels and optional external service integration.
 */

export enum LogLevel {
  DEBUG = 'DEBUG',
  INFO = 'INFO',
  WARN = 'WARN',
  ERROR = 'ERROR',
}

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  data?: any;
  error?: Error;
}

const isDevelopment = import.meta.env.DEV;

export class Logger {
  private static logHistory: LogEntry[] = [];
  private static maxHistorySize = 100;

  /**
   * Log debug message
   */
  static debug(message: string, data?: any) {
    this.log(LogLevel.DEBUG, message, data);
  }

  /**
   * Log info message
   */
  static info(message: string, data?: any) {
    this.log(LogLevel.INFO, message, data);
  }

  /**
   * Log warning message
   */
  static warn(message: string, data?: any) {
    this.log(LogLevel.WARN, message, data);
  }

  /**
   * Log error message
   */
  static error(message: string, error?: Error | any) {
    this.log(LogLevel.ERROR, message, undefined, error);
  }

  /**
   * Main log method
   */
  private static log(level: LogLevel, message: string, data?: any, error?: Error) {
    const timestamp = new Date().toISOString();
    const entry: LogEntry = {
      level,
      message,
      timestamp,
      data,
      error,
    };

    // Store in history
    this.logHistory.push(entry);
    if (this.logHistory.length > this.maxHistorySize) {
      this.logHistory.shift();
    }

    // Console output in development
    if (isDevelopment) {
      const style = this.getStyle(level);
      console.log(
        `%c[${level}] ${timestamp}`,
        style,
        message,
        ...(data ? [data] : []),
        ...(error ? [error] : []),
      );
    }

    // Could send to external service here
    // this.sendToRemote(entry);
  }

  /**
   * Get console style for log level
   */
  private static getStyle(level: LogLevel): string {
    const styles: Record<LogLevel, string> = {
      [LogLevel.DEBUG]: 'color: #888; font-weight: bold;',
      [LogLevel.INFO]: 'color: #0066cc; font-weight: bold;',
      [LogLevel.WARN]: 'color: #ff8800; font-weight: bold;',
      [LogLevel.ERROR]: 'color: #cc0000; font-weight: bold;',
    };
    return styles[level];
  }

  /**
   * Get log history
   */
  static getHistory(level?: LogLevel): LogEntry[] {
    if (!level) return [...this.logHistory];
    return this.logHistory.filter((entry) => entry.level === level);
  }

  /**
   * Clear log history
   */
  static clearHistory() {
    this.logHistory = [];
  }

  /**
   * Export logs as JSON
   */
  static exportLogs(): string {
    return JSON.stringify(this.logHistory, null, 2);
  }
}
