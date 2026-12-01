/**
 * Fantasy Laya Demo：对应 Demo/Unity / Demo/DotNet 的调用案例。
 * Gate 使用 WebSocket（默认 127.0.0.1:20001），先启动 Demo/Laya/Server。
 */
import { Session } from "~/packages/fantasy-laya/src";
import { OuterMessageHelper } from "./Generate/NetworkProtocol/OuterMessageHelper";
import { ErrorCodeEnum, PlayerState } from "./Generate/NetworkProtocol/OuterEnum";
import { OuterOpcode } from "./Generate/NetworkProtocol/OuterOpcode";
import { TestModel, G2C_TestEmptyMessage, M2C_TestRoamingPushMessage } from "./Generate/NetworkProtocol/OuterMessage";
import { G2C_TestEmptyMessageHandler } from "./Handler/G2C_TestEmptyMessageHandler";
import { M2C_TestRoamingPushMessageHandler } from "./Handler/M2C_TestRoamingPushMessageHandler";

const Address = "127.0.0.1:20001";
const TimeoutMs = 10000;

type Example = {
    name: string;
    description: string;
    run: (session: Session) => Promise<void>;
};

const All: Example[] = [
    {
        name: "请求 / 响应",
        description: "客户端发 C2G_TestRequest，等待 Gate 回复 G2C_TestResponse。",
        run: requestResponse,
    },
    {
        name: "单向消息与各种字段类型",
        description: "发一条带全部字段类型的 C2G_TestMessage，再让 Gate 核对。",
        run: messageAllFields,
    },
    {
        name: "枚举字段",
        description: "发 C2G_TestEnumMessage，核对枚举值。",
        run: enumMessage,
    },
    {
        name: "服务器主动推送",
        description: "让 Gate 推 G2C_TestEmptyMessage，客户端 handler 收到。",
        run: serverPush,
    },
    {
        name: "服务器内部通信 Gate → Map",
        description: "Gate 用 PeerMessenger 问 Map，再把结果转给客户端。",
        run: peerToMap,
    },
    {
        name: "没有漫游路由时发漫游消息",
        description: "未打开路由直接发 C2M_TestRoamingRequest，应返回错误码。",
        run: roamingWithoutRoute,
    },
    {
        name: "漫游请求",
        description: "打开到 Map 2 的漫游路由后发 C2M_TestRoamingRequest。",
        run: roamingRequest,
    },
    {
        name: "漫游单向消息与 Map 推送",
        description: "发 C2M_TestRoamingMessage，接收 M2C_TestRoamingPushMessage。",
        run: roamingMessage,
    },
    {
        name: "传送：Map 2 → Map 4",
        description: "Terminus.Transfer 后继续发漫游消息，自动到达 Map 4。",
        run: transfer,
    },
    {
        name: "Scene 生命周期",
        description: "Map OnCreate 准备的数据可通过 peer:lifecycle 取回。",
        run: sceneLifecycleData,
    },
];

export function printList(log: (text: string) => void = console.log): void {
    All.forEach((example, index) => {
        log(`  ${String(index + 1).padStart(2)}. ${example.name}`);
    });
}

export async function runExamples(
    only: number[] = [],
    log: (text: string) => void = console.log,
): Promise<number> {
    let failed = 0;

    for (let i = 0; i < All.length; i++) {
        if (only.length > 0 && only.indexOf(i + 1) < 0) {
            continue;
        }

        const example = All[i];
        log("");
        log(`━━━━ 例子 ${i + 1}：${example.name} ━━━━`);
        log(`说明：${example.description}`);

        let session: Session | null = null;
        try {
            step(log, `连接 Gate ${Address}`);
            session = await withTimeout(Session.connect(Address), TimeoutMs);
            bindPushHandlers(session);
            await withTimeout(example.run(session), TimeoutMs);
            log("结果：✔ 通过");
        } catch (e: any) {
            failed++;
            log(`结果：✘ 失败，${e?.message ?? e}`);
        } finally {
            session?.dispose();
        }
    }

    return failed;
}

function bindPushHandlers(session: Session): void {
    session.on(OuterOpcode.G2C_TestEmptyMessage, (msg: G2C_TestEmptyMessage) => {
        G2C_TestEmptyMessageHandler.handle(msg);
    });
    session.on(OuterOpcode.M2C_TestRoamingPushMessage, (msg: M2C_TestRoamingPushMessage) => {
        M2C_TestRoamingPushMessageHandler.handle(msg);
    });
}

async function requestResponse(session: Session): Promise<void> {
    step(console.log, "→ 发送请求 C2G_TestRequest，Tag = \"echo:你好 Fantasy\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "echo:你好 Fantasy");
    step(console.log, `← 收到响应 G2C_TestResponse，Tag = \"${response.Tag}\"`);
    expect("你好 Fantasy", response.Tag, "Gate 应原样返回参数");
}

async function messageAllFields(session: Session): Promise<void> {
    step(console.log, "→ 发送单向消息 C2G_TestMessage");
    OuterMessageHelper.C2G_TestMessage(
        session,
        "hello",
        [1, 2, 3],
        ["a", "b"],
        [1.5, 2.25],
        new Uint8Array([7, 8, 9]),
        model("m"),
        [model("m1"), model("m2")],
        [[1, 10], [2, 20]],
        [[5, model("f5")]],
        [[PlayerState.Online, 100n], [PlayerState.Busy, 200n]],
        3.5,
    );

    step(console.log, "→ 发送请求 \"result:message\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "result:message");
    step(console.log, `← Gate 收到的内容：${response.Tag}`);
    const expected = [
        "tag=hello", "ids=1,2,3", "names=a,b", "scores=1.5,2.25", "data=7,8,9", "model=m", "models=m1,m2",
        "attributes=1:10,2:20", "friends=5:f5", "equipments=Online:100,Busy:200",
        "position=3.5",
    ].join(";");
    expect(expected, response.Tag, "每个字段都应与发送的值一致");
}

async function enumMessage(session: Session): Promise<void> {
    step(console.log, "→ 发送 C2G_TestEnumMessage");
    OuterMessageHelper.C2G_TestEnumMessage(session, ErrorCodeEnum.InvalidParameter, "hi", PlayerState.Away);
    const response = await OuterMessageHelper.C2G_TestRequest(session, "result:enum");
    step(console.log, `← Gate 收到的内容：${response.Tag}`);
    expect("InvalidParameter|hi|Away", response.Tag, "枚举值应原样到达");
}

async function serverPush(session: Session): Promise<void> {
    const push = G2C_TestEmptyMessageHandler.wait();
    step(console.log, "→ 发送请求 \"push\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "push");
    step(console.log, `← 收到响应，Tag = \"${response.Tag}\"`);
    await push;
    step(console.log, "← 消息处理器收到了推送 G2C_TestEmptyMessage");
}

async function peerToMap(session: Session): Promise<void> {
    step(console.log, "→ 发送请求 \"peer:ping\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "peer:ping");
    step(console.log, `← 收到 Map 经 Gate 转回的回复：\"${response.Tag}\"`);
    expect("Map:ping", response.Tag, "回复应来自 Map");
}

async function sceneLifecycleData(session: Session): Promise<void> {
    step(console.log, "→ 发送请求 \"peer:lifecycle\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "peer:lifecycle");
    step(console.log, `← Map 回复：\"${response.Tag}\"`);
    const ok = response.Tag?.endsWith(", loaded in OnCreate") === true && response.Tag.startsWith("map data of Map ");
    expect(true, ok, "回复应是 OnCreate 准备好的地图数据");
}

async function roamingWithoutRoute(session: Session): Promise<void> {
    step(console.log, "→ 不打开路由，直接发送漫游请求");
    const response = await OuterMessageHelper.C2M_TestRoamingRequest(session, "没有路由");
    step(console.log, `← 收到响应，ErrorCode = ${response.ErrorCode}`);
    if (response.ErrorCode === 0) {
        throw new Error("没有打开路由，漫游请求却返回了成功");
    }
}

async function roamingRequest(session: Session): Promise<void> {
    const roamingId = await openRoaming(session);
    step(console.log, "→ 发送漫游请求 C2M_TestRoamingRequest，Tag = \"ping\"");
    const response = await OuterMessageHelper.C2M_TestRoamingRequest(session, "ping");
    const parsed = parseRoamingTag(response.Tag);
    step(console.log, `← 收到 Map ${parsed.sceneId} 的回复：RoamingId = ${parsed.id}，Tag = \"${parsed.tag}\"`);
    expect(0, response.ErrorCode, "漫游请求应成功");
    expect("2", parsed.sceneId, "路由打开在 Map 2");
    expect(roamingId, parsed.id, "请求应落在打开的 Terminus 上");
}

async function roamingMessage(session: Session): Promise<void> {
    const roamingId = await openRoaming(session);
    M2C_TestRoamingPushMessageHandler.clear();
    step(console.log, "→ 发送漫游单向消息 C2M_TestRoamingMessage");
    OuterMessageHelper.C2M_TestRoamingMessage(session);
    const push = await M2C_TestRoamingPushMessageHandler.next();
    const [sceneId, id] = split2(push);
    step(console.log, `← 收到 Map ${sceneId} 推来的消息，RoamingId = ${id}`);
    expect(roamingId, id, "推送应来自这个连接的 Terminus");
}

async function transfer(session: Session): Promise<void> {
    await openRoaming(session);
    await expectRoamingOn(session, "2", "传送前");

    step(console.log, "→ 发送漫游请求 \"transfer\"");
    const response = await OuterMessageHelper.C2M_TestRoamingRequest(session, "transfer");
    step(console.log, `← 传送完成：${response.Tag}，ErrorCode = ${response.ErrorCode}`);
    expect(0, response.ErrorCode, "传送应成功");

    await expectRoamingOn(session, "4", "传送后");
    M2C_TestRoamingPushMessageHandler.clear();
    OuterMessageHelper.C2M_TestRoamingMessage(session);
    const [sceneId] = split2(await M2C_TestRoamingPushMessageHandler.next());
    expect("4", sceneId, "传送后的单向消息应到达 Map 4");
}

async function openRoaming(session: Session): Promise<string> {
    step(console.log, "→ 发送请求 \"roaming-open\"");
    const response = await OuterMessageHelper.C2G_TestRequest(session, "roaming-open");
    expect(0, response.ErrorCode, "打开路由应成功");
    step(console.log, `← 路由已打开，RoamingId = ${response.Tag}`);
    return response.Tag;
}

async function expectRoamingOn(session: Session, expectedSceneId: string, when: string): Promise<void> {
    step(console.log, `→ ${when}发送漫游请求 \"where\"`);
    const response = await OuterMessageHelper.C2M_TestRoamingRequest(session, "where");
    const parsed = parseRoamingTag(response.Tag);
    step(console.log, `← 由 Map ${parsed.sceneId} 处理`);
    expect(expectedSceneId, parsed.sceneId, `${when}请求应由 Map ${expectedSceneId} 处理`);
}

function model(tag: string): TestModel {
    const m = new TestModel();
    m.Tag = tag;
    return m;
}

function parseRoamingTag(text: string): { sceneId: string; id: string; tag: string } {
    const parts = text.split("|");
    if (parts.length !== 3) {
        throw new Error(`无法解析漫游回复 \"${text}\"`);
    }
    return { sceneId: parts[0], id: parts[1], tag: parts[2] };
}

function split2(text: string): [string, string] {
    const parts = text.split("|");
    if (parts.length !== 2) {
        throw new Error(`无法解析推送 \"${text}\"`);
    }
    return [parts[0], parts[1]];
}

function step(log: (text: string) => void, text: string): void {
    log(`  ${text}`);
}

function expect<T>(expected: T, actual: T, reason: string): void {
    if (expected !== actual) {
        throw new Error(`${reason}。期望 ${expected}，实际 ${actual}`);
    }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`${ms} 秒内没有完成`)), ms);
        promise.then(
            (value) => {
                clearTimeout(timer);
                resolve(value);
            },
            (error) => {
                clearTimeout(timer);
                reject(error);
            },
        );
    });
}
