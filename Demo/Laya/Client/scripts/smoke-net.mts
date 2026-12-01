/**
 * 无 Laya IDE 的网络冒烟测试：复用 Packages/Client/Laya + 生成协议，连 WebSocket Gate。
 * 运行：npx --yes tsx scripts/smoke-net.mts
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Session, MessageRegistry } from "../../../../Packages/Client/Laya/src/index.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientRoot = path.resolve(__dirname, "..");
const packageIndex = path.resolve(clientRoot, "../../../Packages/Client/Laya/src/index.ts");
const genRoot = path.resolve(clientRoot, "src/Generate/NetworkProtocol");

async function loadGeneratedOuterMessage() {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "fantasy-laya-smoke-"));
  const fantasyUrl = JSON.stringify(pathToFileURL(packageIndex).href);
  for (const name of ["OuterOpcode.ts", "OuterEnum.ts", "OuterMessage.ts"]) {
    let text = await fs.readFile(path.join(genRoot, name), "utf8");
    text = text
      .replaceAll('"~/packages/fantasy-laya/src"', fantasyUrl)
      .replaceAll("'~/packages/fantasy-laya/src'", fantasyUrl);
    await fs.writeFile(path.join(tmp, name), text, "utf8");
  }
  return import(pathToFileURL(path.join(tmp, "OuterMessage.ts")).href);
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const proto = await loadGeneratedOuterMessage();
  const register = MessageRegistry.register.bind(MessageRegistry);
  register(proto.C2G_TestEmptyMessage.opcode, proto.C2G_TestEmptyMessage.decode);
  register(proto.C2G_TestMessage.opcode, proto.C2G_TestMessage.decode);
  register(proto.C2G_TestRequest.opcode, proto.C2G_TestRequest.decode, proto.G2C_TestResponse.opcode);
  register(proto.G2C_TestResponse.opcode, proto.G2C_TestResponse.decode);
  register(proto.C2G_TestRequestPushMessage.opcode, proto.C2G_TestRequestPushMessage.decode);
  register(proto.G2C_TestEmptyMessage.opcode, proto.G2C_TestEmptyMessage.decode);
  register(proto.C2M_TestRoamingMessage.opcode, proto.C2M_TestRoamingMessage.decode);
  register(proto.C2M_TestRoamingRequest.opcode, proto.C2M_TestRoamingRequest.decode, proto.M2C_TestRoamingResponse.opcode);
  register(proto.M2C_TestRoamingResponse.opcode, proto.M2C_TestRoamingResponse.decode);
  register(proto.M2C_TestRoamingPushMessage.opcode, proto.M2C_TestRoamingPushMessage.decode);
  register(proto.C2G_TestEnumMessage.opcode, proto.C2G_TestEnumMessage.decode);

  console.log("[smoke] connecting ws://127.0.0.1:20001 ...");
  const session = await Session.connect("127.0.0.1:20001", {
    connectTimeout: 5000,
    heartbeatInterval: 2000,
    heartbeatTimeout: 8000,
    autoReconnect: 0,
  });
  console.log("[smoke] connected + handshake ok");

  const echo = new proto.C2G_TestRequest();
  echo.Tag = "echo:你好 Fantasy";
  const echoResp = await session.call(echo);
  console.log(`[smoke] RPC echo Tag=${echoResp.Tag}`);
  if (echoResp.Tag !== "你好 Fantasy") {
    throw new Error(`unexpected echo: ${echoResp.Tag}`);
  }

  let pushed = false;
  session.on(proto.G2C_TestEmptyMessage.opcode, () => {
    pushed = true;
  });
  const push = new proto.C2G_TestRequest();
  push.Tag = "push";
  const pushResp = await session.call(push);
  for (let i = 0; i < 20 && !pushed; i++) {
    await delay(100);
  }
  console.log(`[smoke] push response=${pushResp.Tag}, handler=${pushed}`);
  if (!pushed) {
    throw new Error("server push not received");
  }

  const open = new proto.C2G_TestRequest();
  open.Tag = "roaming-open";
  const openResp = await session.call(open);
  console.log(`[smoke] roaming-open ErrorCode=${openResp.ErrorCode}, Tag=${openResp.Tag}`);
  if (openResp.ErrorCode !== 0) {
    throw new Error(`roaming-open failed: ${openResp.ErrorCode}`);
  }

  const roaming = new proto.C2M_TestRoamingRequest();
  roaming.Tag = "ping";
  const roamingResp = await session.call(roaming);
  console.log(`[smoke] roaming ping Tag=${roamingResp.Tag}, ErrorCode=${roamingResp.ErrorCode}`);
  if (roamingResp.ErrorCode !== 0) {
    throw new Error(`roaming request failed: ${roamingResp.ErrorCode}`);
  }

  session.dispose();
  console.log("[smoke] PASS");
}

main().catch((error) => {
  console.error("[smoke] FAIL", error);
  process.exitCode = 1;
});
