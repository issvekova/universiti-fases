"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X, UserRound, BookOpen } from "lucide-react";
import type { Person } from "@/types";
import { fullName } from "@/lib/config";
export function Portrait({
  person,
  anonymous = false,
}: {
  person: Person;
  anonymous?: boolean;
}) {
  return (
    <div className="portrait">
      {person.photo_url ? (
        <img
          src={person.photo_url}
          alt={anonymous ? "Портрет для задания" : fullName(person)}
          style={{ objectPosition: `${person.focus_x}% ${person.focus_y}%` }}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <UserRound size={70} />
      )}
    </div>
  );
}
export function ProgressBar({
  value,
  label,
}: {
  value: number;
  label?: string;
}) {
  return (
    <div
      className="progress"
      role="progressbar"
      aria-label={label || "Прогресс"}
      aria-valuenow={Math.min(100, value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <span style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}
export function Empty({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty card">
      <BookOpen size={42} />
      <h2>{title}</h2>
      <div className="muted">{children}</div>
    </div>
  );
}
export function Modal({
  open,
  onOpenChange,
  title,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content className="modal">
          <div className="section-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Закрыть">
              <X />
            </Dialog.Close>
          </div>
          <Dialog.Description className="sr-only">
            Просмотрите информацию и выберите действие.
          </Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
