"use client";

import { FileText, ImageOff, Paperclip, Send } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { getAttachmentUrl } from "@/lib/api/chat";
import { errorMessage } from "@/lib/api/core";
import { useOpenFile } from "@/lib/hooks";
import { useAttachmentUrl } from "@/lib/queries";
import type { ChatMessage } from "@/lib/types";
import { cn, fmtTime, looksLikeImage } from "@/lib/utils";
import { useToast } from "./overlay";
import { CenteredSpinner, Chip, ErrorText, IconButton, Spinner } from "./ui";

/**
 * A chat: messages oldest to newest, pinned to the bottom, with the composer
 * underneath. The list is laid out bottom-up (column-reverse) so it stays
 * scrolled to the newest message as new ones arrive.
 */
export function ChatPanel({
  messages,
  error,
  myId,
  namesById,
  onSend,
}: {
  messages: ChatMessage[] | undefined;
  error: unknown;
  myId: string;
  /** When given, other people's messages are labelled with their name. */
  namesById?: Map<string, string>;
  onSend: (body: string | null, file: File | null) => Promise<void>;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto px-4 py-3">
        {messages === undefined ? (
          error ? (
            <ErrorText error={error} />
          ) : (
            <CenteredSpinner />
          )
        ) : messages.length === 0 ? (
          <p className="m-auto text-ink-muted">No messages yet. Say hello!</p>
        ) : (
          <div className="mx-auto w-full max-w-3xl space-y-2">
            {messages.map((m) => {
              const isMine = m.sender_id === myId;
              return (
                <MessageBubble
                  key={m.id}
                  message={m}
                  isMine={isMine}
                  senderLabel={!isMine && namesById ? (namesById.get(m.sender_id) ?? "Unknown") : undefined}
                />
              );
            })}
          </div>
        )}
      </div>
      <MessageInput onSend={onSend} />
    </div>
  );
}

function MessageBubble({ message, isMine, senderLabel }: { message: ChatMessage; isMine: boolean; senderLabel?: string }) {
  const openFile = useOpenFile();
  const hasBody = message.body != null && message.body.length > 0;
  const isImage = message.file_key != null && looksLikeImage(message.file_name);
  const open = () => void openFile(() => getAttachmentUrl(message.file_key!));

  return (
    <div className={cn("flex flex-col gap-1", isMine ? "items-end" : "items-start")}>
      <div className={cn("flex max-w-[75%] flex-col gap-1", isMine ? "items-end" : "items-start")}>
        {senderLabel && <span className="px-1 text-xs font-medium text-ink-muted">{senderLabel}</span>}
        {isImage ? (
          <button type="button" onClick={open} className="overflow-hidden rounded-xl" aria-label="Open image">
            <AttachmentImage fileKey={message.file_key!} />
          </button>
        ) : (
          message.file_key && (
            <Chip icon={<FileText className="size-4 text-ink-muted" aria-hidden />} onClick={open}>
              {message.file_name ?? "Attachment"}
            </Chip>
          )
        )}
        {hasBody && (
          <p
            className={cn(
              "rounded-2xl px-3.5 py-2 break-words whitespace-pre-wrap",
              isMine ? "bg-brand text-white" : "bg-[#e8eaed] text-ink",
            )}
          >
            {message.body}
          </p>
        )}
        <time dateTime={message.created_at} className="px-1 text-xs text-ink-muted">
          {fmtTime(message.created_at)}
        </time>
      </div>
    </div>
  );
}

function AttachmentImage({ fileKey }: { fileKey: string }) {
  const url = useAttachmentUrl(fileKey);
  const [broken, setBroken] = useState(false);
  if (url.isPending) {
    return (
      <span className="flex size-40 items-center justify-center bg-[#e8eaed]">
        <Spinner className="size-5 text-ink-muted" />
      </span>
    );
  }
  if (url.error || broken) {
    return (
      <span className="flex h-20 w-40 items-center justify-center bg-[#e8eaed] text-ink-muted">
        <ImageOff className="size-5" aria-label="Image unavailable" />
      </span>
    );
  }
  return <img src={url.data} alt="" className="max-h-52 max-w-full object-cover" onError={() => setBroken(true)} />;
}

function MessageInput({ onSend }: { onSend: (body: string | null, file: File | null) => Promise<void> }) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    const body = text.trim();
    if ((!body && !file) || sending) return;
    setSending(true);
    try {
      await onSend(body || null, file);
      setText("");
      setFile(null);
    } catch (e) {
      toast(errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  return (
    <div className="border-t border-line bg-white px-2 py-2">
      <div className="mx-auto max-w-3xl">
        {file && (
          <div className="px-2 pb-2">
            <Chip icon={<Paperclip className="size-4 text-ink-muted" aria-hidden />} onRemove={() => setFile(null)}>
              {file.name}
            </Chip>
          </div>
        )}
        <div className="flex items-end gap-1">
          <IconButton label="Attach a file or image" disabled={sending} onClick={() => fileInput.current?.click()}>
            <Paperclip className="size-5" />
          </IconButton>
          <input
            ref={fileInput}
            type="file"
            hidden
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              e.target.value = "";
            }}
          />
          <textarea
            aria-label="Message"
            placeholder="Message"
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            className="max-h-32 min-h-10 flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-2 text-[15px] outline-none field-sizing-content focus:border-brand focus:ring-1 focus:ring-brand"
          />
          <IconButton label="Send" tone="filled" disabled={sending} onClick={() => void send()}>
            {sending ? <Spinner className="size-4" /> : <Send className="size-4" />}
          </IconButton>
        </div>
      </div>
    </div>
  );
}
