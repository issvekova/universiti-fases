"use client";
import { TECHNICAL_ERROR } from "@/lib/errors";
import { ErrorText } from "@/components/error-text";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import type { Content, Progress, Profile } from "@/types";
import { emptyProgress } from "@/lib/config";
type State = {
  content: Content;
  progress: Progress;
  profile: Profile | null;
  admin: boolean;
  ready: boolean;
  saveProgress: (p: Progress) => void;
  refresh: () => Promise<void>;
  notice: string;
  setNotice: (s: string) => void;
};
const Context = createContext<State | null>(null);
export function Provider({
  content,
  children,
}: {
  content: Content;
  children: React.ReactNode;
}) {
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [admin, setAdmin] = useState(false);
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState("");
  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/profile", { cache: "no-store" });
      if (!r.ok) throw new Error("Profile request failed");
      const d = await r.json();
      if (d.profile) {
        setProfile(d.profile);
        setProgress(d.profile.progress);
        setAdmin(d.admin);
      } else {
        setProfile(null);
        setAdmin(false);
      }
    } catch {
      setNotice(TECHNICAL_ERROR);
    }
  }, []);
  useEffect(() => {
    let alive = true;
    const initialize = async () => {
      await Promise.resolve();
      if (!alive) return;
      try {
        const raw = localStorage.getItem("faces-progress-v1");
        if (raw) setProgress({ ...emptyProgress(), ...JSON.parse(raw) });
      } catch {
        /* Storage may be unavailable. */
      }
      await refresh();
      if (alive) setReady(true);
    };
    void initialize();
    return () => {
      alive = false;
    };
  }, [content.connected, refresh]);
  const saveProgress = (p: Progress) => {
    setProgress(p);
    if (!profile)
      try {
        localStorage.setItem("faces-progress-v1", JSON.stringify(p));
      } catch {
        setNotice(TECHNICAL_ERROR);
      }
  };
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(timer);
  }, [notice]);
  return (
    <Context.Provider
      value={{
        content,
        progress,
        profile,
        admin,
        ready,
        saveProgress,
        refresh,
        notice,
        setNotice,
      }}
    >
      {children}
      {notice && (
        <div role="status" className="toast">
          <ErrorText message={notice} />
        </div>
      )}
    </Context.Provider>
  );
}
export function useApp() {
  const c = useContext(Context);
  if (!c) throw new Error("Provider required");
  return c;
}
