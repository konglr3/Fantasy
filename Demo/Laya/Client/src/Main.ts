import { MessageRegistry } from "~/packages/fantasy-laya/src";
import { registerOuterMessages } from "./Generate/NetworkProtocol/OuterMessage";
import { printList, runExamples } from "./Examples";

const { regClass } = Laya;

@regClass()
export class Main extends Laya.Script {
    private _running = false;

    onStart(): void {
        registerOuterMessages(MessageRegistry.register.bind(MessageRegistry));
        console.log("Fantasy Laya Demo");
        console.log("可用例子：");
        printList();
        console.log("启动后自动运行全部例子；请先启动 Demo/Laya/Server（WebSocket :20001）");
        this.runAll();
    }

    private async runAll(): Promise<void> {
        if (this._running) {
            return;
        }
        this._running = true;
        try {
            const failed = await runExamples();
            console.log("");
            console.log(failed === 0 ? "全部通过" : `失败 ${failed} 个`);
        } catch (e) {
            console.error(e);
        } finally {
            this._running = false;
        }
    }
}
