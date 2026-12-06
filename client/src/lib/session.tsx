import { createContext, useContext } from "react";
import type { Account } from "./types";
export const SessionContext = createContext<{
  user: Account | null;
  setUser: (u: Account | null) => void;
}>({ user: null, setUser: () => {} });
export const useSession = () => useContext(SessionContext);
export function useAccount() {
  const { user } = useSession();
  if (!user) throw new Error("Session required");
  return user;
}
