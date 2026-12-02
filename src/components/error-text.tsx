import { SUPPORT_URL } from "@/lib/errors";

export function ErrorText({ message }: { message: string }) {
  const parts = message.split("@issvekova");
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {i > 0 && (
            <a href={SUPPORT_URL} target="_blank" rel="noopener noreferrer">
              @issvekova
            </a>
          )}
          {part}
        </span>
      ))}
    </>
  );
}
