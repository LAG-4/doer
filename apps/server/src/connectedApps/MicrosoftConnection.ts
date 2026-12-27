import * as HostProcess from "@t3tools/shared/HostProcess";
// oxlint-disable effecttsgo/node-builtin-import -- This boundary needs Node APIs.
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { ServerSecretStore } from "../auth/ServerSecretStore.ts";
import { MicrosoftAccount } from "./MicrosoftAccount.ts";
export class MicrosoftConnection extends Context.Service<MicrosoftConnection, MicrosoftAccount>()(
  "@lag4/doer-cli/connectedApps/MicrosoftConnection",
) {}
export const layer = Layer.effect(
  MicrosoftConnection,
  Effect.gen(function* () {
    const secrets = yield* ServerSecretStore;
    const environment = yield* HostProcess.Environment;
    const runPromise = Effect.runPromiseWith(yield* Effect.context<never>());
    return new MicrosoftAccount({
      clientId: environment.DOER_MICROSOFT_CLIENT_ID?.trim() ?? "",
      fetch: globalThis.fetch,
      storage: {
        get: (name) => runPromise(secrets.get(name)).then(Option.getOrNull),
        set: (name, value) => runPromise(secrets.set(name, value)),
        remove: (name) => runPromise(secrets.remove(name)),
      },
    });
  }),
);
