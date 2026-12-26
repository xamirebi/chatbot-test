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
        <li key={item.id} className="border-t pt-2 text-center text-sm">
          {item.content}
        </li>
      ) : item.role === "user" ? (
        <li key={item.id} className="flex justify-end">
          <p>{item.content}</p>
        </li>
      ) : (
        <li key={item.id} className="max-w-[85%]">
          <p>{item.content || "Thinking…"}</p>
        </li>
      )}
    </>
  );
});

export default ChatMessages;
