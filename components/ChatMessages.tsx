import React from "react";
import { Item } from "./Chat";

const ChatMessages = React.memo(function ChatMessages({
  item,
}: {
  item: Item;
}) {
  return (
    <>
      {item.kind ? (
        <li className="flex justify-center py-2">
          <p
            className={`rounded-full border px-4 py-1.5 text-xs ${
              item.kind === "error"
                ? "border-red-500/20 bg-red-500/10 text-red-500"
                : "border-line bg-surface text-muted"
            }`}
          >
            {item.content}
          </p>
        </li>
      ) : item.role === "user" ? (
        <li className="flex justify-end py-1">
          <div className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-3 text-sm leading-7 text-white shadow-sm">
            <p className="whitespace-pre-wrap wrap-break-word">
              {item.content}
            </p>
          </div>
        </li>
      ) : (
        <li className="flex justify-start py-1">
          <div className="max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-sm leading-7 shadow-sm">
            <p className="whitespace-pre-wrap wrap-break-word text-ink">
              {item.content || (
                <span className="animate-pulse text-muted">Thinking...</span>
              )}
            </p>
          </div>
        </li>
      )}
    </>
  );
});

export default ChatMessages;
