/** 可替换的日志接口，默认走 console，方便多项目接入。 */
export interface ILogger {
    logNet(message: string, ...args: any[]): void;
    warn(message: string, ...args: any[]): void;
    error(message: string | Error, ...args: any[]): void;
}

class ConsoleLogger implements ILogger {
    logNet(message: string, ...args: any[]): void {
        console.log(`[FantasyNet] ${message}`, ...args);
    }

    warn(message: string, ...args: any[]): void {
        console.warn(`[FantasyNet] ${message}`, ...args);
    }

    error(message: string | Error, ...args: any[]): void {
        console.error(`[FantasyNet]`, message, ...args);
    }
}

export const Logger: ILogger = new ConsoleLogger();

export function setLogger(logger: ILogger): void {
    Object.assign(Logger, logger);
}
