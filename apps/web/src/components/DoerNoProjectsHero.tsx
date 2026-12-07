import { T, msg as doerMessage } from "gt-react";
import { m as resolveDoerMessage } from "~/i18n/messages";
import { MessageSquareDashedIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { openCommandPalette } from "../commandPaletteBus";
import { useEnsureInboxProject } from "../hooks/useEnsureInboxProject";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { useScratchProject } from "../hooks/useScratchProject";
import { usePrimaryEnvironmentId } from "../state/environments";
import { isElectron } from "../env";
import { Button } from "./ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "./ui/empty";
import { SidebarInset } from "./ui/sidebar";
import { WorkspacePageHeader } from "./WorkspacePageHeader";

export function DoerNoProjectsHero() {
  const openAddProject = () => openCommandPalette({ open: "add-project" });
  const { handleNewThread } = useHandleNewThread();
  const { prepareInboxProject, settleInboxProject, isInboxCapable } = useEnsureInboxProject();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const { scratchEnvironmentId, startScratchThread } = useScratchProject();
  const scratchTargetEnvironmentId = scratchEnvironmentId(primaryEnvironmentId);
  const [failed, setFailed] = useState(false);

  // Opens the inbox draft instantly; creation settles behind it. A null
  // draft is not a failure: another navigation already won the race.
  const startChatting = async () => {
    setFailed(false);
    const prepared = prepareInboxProject();
    if (prepared === null) {
      setFailed(true);
      return;
    }
    await handleNewThread(prepared.ref, { replace: true }).catch(() => undefined);
    if (!prepared.isNew) {
      return;
    }
    const finalRef = await settleInboxProject(prepared.projectId);
    if (finalRef === null) {
      setFailed(true);
    } else if (finalRef.projectId !== prepared.ref.projectId) {
      await handleNewThread(finalRef, { replace: true }).catch(() => undefined);
    }
  };

  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden bg-background">
        {/* The desktop window only moves where CSS opts in, so keep a titlebar strip. */}
        {isElectron ? <WorkspacePageHeader electron /> : null}
        <Empty size="hero" className="flex-1">
          <div className="w-full max-w-lg px-8 py-12">
            <EmptyHeader className="max-w-none">
              <EmptyTitle>
                <T>What should we work on?</T>
              </EmptyTitle>
              <EmptyDescription className="mt-2">
                {isInboxCapable
                  ? resolveDoerMessage(
                      doerMessage("Start chatting right away, or add a folder as a Space first."),
                    )
                  : resolveDoerMessage(doerMessage("Add a Space to start your first Task."))}
              </EmptyDescription>
              {failed ? (
                <p role="alert" className="mt-3 text-sm text-destructive">
                  <T>Could not set up your space. Try again or add a Space.</T>
                </p>
              ) : null}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {isInboxCapable ? (
                  <>
                    <Button size="sm" onClick={() => void startChatting()}>
                      <T>Start chatting</T>
                    </Button>
                    <Button size="sm" variant="ghost-muted" onClick={openAddProject}>
                      <PlusIcon className="size-4" />
                      <T>Add Space</T>
                    </Button>
                  </>
                ) : (
                  <Button size="sm" onClick={openAddProject}>
                    <PlusIcon className="size-4" />
                    <T>Add Space</T>
                  </Button>
                )}
                {scratchTargetEnvironmentId === null ? null : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void startScratchThread(scratchTargetEnvironmentId)}
                  >
                    <MessageSquareDashedIcon className="size-4" />
                    <T>Start without a Space</T>
                  </Button>
                )}
              </div>
            </EmptyHeader>
          </div>
        </Empty>
      </div>
    </SidebarInset>
  );
}
