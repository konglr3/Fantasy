# fantasy-laya（@fantasy/laya）

Fantasy Next 的 LayaAir / TypeScript 客户端 SDK。

网络层基于 oops-net `assets/script/net` 二次开发，协议对齐 Fantasy 外网包头与 ProtoBuf。

## 在 Laya 工程中引用（推荐）

把本目录联接到 Laya 工程的 `packages/` 下：

```bat
cd YourLayaProject
mklink /J packages\fantasy-laya D:\path\to\Fantasy\Packages\Client\Laya
```

代码中按 Laya 约定导入：

```ts
import { Session, MessageRegistry } from "~/packages/fantasy-laya/src";
```

`tsconfig.json` 可补充（通常默认已有 `~/packages/*`）：

```json
{
  "compilerOptions": {
    "paths": {
      "~/packages/*": ["./packages/*", "./library/packages/*"],
      "~/packages/fantasy-laya/src": ["./packages/fantasy-laya/src/index.ts"]
    }
  }
}
```

## 快速开始

```ts
import { Session, MessageRegistry } from "~/packages/fantasy-laya/src";
import { registerOuterMessages } from "./Generate/NetworkProtocol/OuterMessage";
import { OuterMessageHelper } from "./Generate/NetworkProtocol/OuterMessageHelper";
import { OuterOpcode } from "./Generate/NetworkProtocol/OuterOpcode";

registerOuterMessages(MessageRegistry.register.bind(MessageRegistry));

const session = await Session.connect("127.0.0.1:20001");
const response = await OuterMessageHelper.C2G_TestRequest(session, "echo:hello");
console.log(response.Tag);
session.dispose();
```

## 协议导出

```bash
cd Tools/ProtocolExport/ProtocolExport
dotnet run --no-launch-profile -- -p ../NetworkProtocol -o c:ts=../../../Demo/Laya/Client/src/Generate/NetworkProtocol
```

## 目录

```
src/
  net/           # oops-net 二次开发 + Fantasy Session
  serialize/     # 最小 ProtoBuf 编解码
  index.ts       # 包入口
```

Demo 见 `Demo/Laya/Client`。Gate 需开启 WebSocket 外网。
