import type { G2C_TestEmptyMessage } from "../Generate/NetworkProtocol/OuterMessage";

/** 接收 Gate 主动推来的 G2C_TestEmptyMessage。 */
export class G2C_TestEmptyMessageHandler {
    static waiter: { resolve: () => void } | null = null;

    static handle(_message: G2C_TestEmptyMessage): void {
        G2C_TestEmptyMessageHandler.waiter?.resolve();
        G2C_TestEmptyMessageHandler.waiter = null;
    }

    static wait(): Promise<void> {
        return new Promise((resolve) => {
            G2C_TestEmptyMessageHandler.waiter = { resolve };
        });
    }
}
