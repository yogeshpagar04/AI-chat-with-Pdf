import { useState } from "react";
import { getOrCreateWorkspaceId, setWorkspaceId } from "../services/api";

export function useWorkspace() {
  const [workspaceId, setCurrentWorkspaceId] = useState(() =>
    getOrCreateWorkspaceId()
  );

  const switchWorkspace = (nextId) => {
    const updated = setWorkspaceId(nextId);
    setCurrentWorkspaceId(updated);
    return updated;
  };

  const createNewWorkspace = () => {
    const randomPart = Math.random().toString(36).slice(2, 10);
    return switchWorkspace(`user_${randomPart}`);
  };

  return { workspaceId, switchWorkspace, createNewWorkspace };
}
