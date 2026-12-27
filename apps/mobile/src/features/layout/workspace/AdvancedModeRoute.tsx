import { useGT } from "gt-react-native";
import type { ComponentType } from "react";
import { View } from "react-native";

import { EmptyState } from "../../../components/ui/EmptyState";
import { useSimpleModeEnabled } from "../../threads/use-simple-mode-enabled";

/** Register once with the navigator so hidden routes cannot mount their controls or queries. */
export function withAdvancedMode<Props extends object>(Screen: ComponentType<Props>) {
  return function AdvancedModeRoute(props: Props) {
    const simple = useSimpleModeEnabled();
    const gt = useGT();
    if (!simple) return <Screen {...props} />;
    return (
      <View className="flex-1 items-center justify-center bg-screen">
        <EmptyState
          variant="plain"
          title={gt`Available in Advanced mode`}
          detail={gt`Turn off Simple Mode in Settings → Labs to use this feature.`}
        />
      </View>
    );
  };
}
