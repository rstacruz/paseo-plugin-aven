import { Icon } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { TaskPriority, TaskStatus } from "../../shared/types";
import type { AvenTokens } from "../theme/tokens";

const BAR_HEIGHTS = [5, 9, 12] as const;
const PRIORITY_FILLED: Record<TaskPriority, number> = {
  urgent: 3,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

export function priorityColor(priority: TaskPriority, tokens: AvenTokens) {
  switch (priority) {
    case "urgent":
      return tokens.prUrgent;
    case "high":
      return tokens.prHigh;
    case "medium":
      return tokens.muted;
    case "low":
    case "none":
      return tokens.faint;
  }
}

export function PriorityGlyph({
  priority,
  tokens,
}: {
  readonly priority: TaskPriority;
  readonly tokens: AvenTokens;
}) {
  const color = priorityColor(priority, tokens);
  const filled = PRIORITY_FILLED[priority];

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${priority} priority`}>
      {priority === "urgent" ? (
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 3,
            backgroundColor: color,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View style={{ width: 1.75, height: 4.5, borderRadius: 1, backgroundColor: tokens.panel }} />
          <View
            style={{
              width: 2,
              height: 2,
              borderRadius: 1,
              marginTop: 1.25,
              backgroundColor: tokens.panel,
            }}
          />
        </View>
      ) : priority === "none" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 1.25 }}>
          {[0, 1, 2].map((bar) => (
            <View
              key={bar}
              style={{ width: 2.5, height: 1.5, borderRadius: 0.5, backgroundColor: color }}
            />
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 1.25, height: 12 }}>
          {BAR_HEIGHTS.map((height, index) => (
            <View
              key={height}
              style={{
                width: 2.5,
                height,
                borderRadius: 0.75,
                backgroundColor: color,
                opacity: index < filled ? 1 : 0.25,
              }}
            />
          ))}
        </View>
      )}
    </View>
  );
}

export function statusColor(status: TaskStatus, tokens: AvenTokens) {
  switch (status) {
    case "active":
      return tokens.stActive;
    case "todo":
      return tokens.stTodo;
    case "inbox":
      return tokens.accent;
    case "backlog":
    case "done":
    case "canceled":
      return tokens.faint;
  }
}

export function StatusGlyph({
  status,
  tokens,
}: {
  readonly status: TaskStatus;
  readonly tokens: AvenTokens;
}) {
  const color = statusColor(status, tokens);

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={status}>
      {status === "done" || status === "canceled" ? (
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: color,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text
            style={{
              color: tokens.panel,
              fontSize: status === "done" ? 8 : 7,
              lineHeight: 10,
              fontWeight: "700",
            }}
          >
            {status === "done" ? "✓" : "✕"}
          </Text>
        </View>
      ) : (
        <View
          style={{
            width: 11,
            height: 11,
            borderRadius: 5.5,
            borderWidth: 1.5,
            borderColor: color,
            borderStyle:
              status === "inbox" ? "dotted" : status === "backlog" ? "dashed" : "solid",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {status === "active" ? (
            <View
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                right: 0,
                width: 4.5,
                backgroundColor: color,
              }}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

export function EpicGlyph({ tokens }: { readonly tokens: AvenTokens }) {
  return (
    <Text accessible={false} style={{ color: tokens.epic, fontSize: 12, lineHeight: 15 }}>
      ★
    </Text>
  );
}

export function ImageGlyph({ tokens }: { readonly tokens: AvenTokens }) {
  return <Icon name="Image" size={11} color={tokens.muted} />;
}
