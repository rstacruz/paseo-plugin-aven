import type { PluginTheme } from "@getpaseo/plugin";
import { useMemo } from "react";
import { Text, View, type TextStyle, type ViewStyle } from "react-native";
import { createAvenStyles } from "../theme/styles";
import { parseInline, parseMarkdown, type InlineToken, type MarkdownBlock } from "./markdown-parse";

interface MarkdownStyles {
  mdBlocks: ViewStyle;
  mdParagraph: TextStyle;
  mdHeading: TextStyle;
  mdHeadingLarge: TextStyle;
  mdCode: TextStyle;
  mdBold: TextStyle;
  mdItalic: TextStyle;
  mdStrike: TextStyle;
  mdLink: TextStyle;
  mdCodeBlock: ViewStyle;
  mdCodeBlockText: TextStyle;
  mdQuote: ViewStyle;
  mdList: ViewStyle;
  mdListRow: ViewStyle;
  mdListMarker: TextStyle;
  mdListText: TextStyle;
  mdRule: ViewStyle;
}

function Inline({ tokens, styles, onOpenLink }: {
  tokens: readonly InlineToken[];
  styles: MarkdownStyles;
  onOpenLink: (url: string) => void;
}) {
  return (
    <>
      {tokens.map((token, index) => {
        switch (token.kind) {
          case "text":
            return <Text key={index}>{token.text}</Text>;
          case "code":
            return (
              <Text key={index} style={styles.mdCode}>
                {token.text}
              </Text>
            );
          case "bold":
            return (
              <Text key={index} style={styles.mdBold}>
                <Inline tokens={token.children} styles={styles} onOpenLink={onOpenLink} />
              </Text>
            );
          case "italic":
            return (
              <Text key={index} style={styles.mdItalic}>
                <Inline tokens={token.children} styles={styles} onOpenLink={onOpenLink} />
              </Text>
            );
          case "strike":
            return (
              <Text key={index} style={styles.mdStrike}>
                <Inline tokens={token.children} styles={styles} onOpenLink={onOpenLink} />
              </Text>
            );
          case "link": {
            const content = <Inline tokens={token.children} styles={styles} onOpenLink={onOpenLink} />;
            if (token.url === null) return <Text key={index}>{content}</Text>;
            const url = token.url;
            return (
              <Text key={index} accessibilityRole="link" style={styles.mdLink} onPress={() => onOpenLink(url)}>
                {content}
              </Text>
            );
          }
        }
      })}
    </>
  );
}

function Blocks({ blocks, styles, onOpenLink }: {
  blocks: readonly MarkdownBlock[];
  styles: MarkdownStyles;
  onOpenLink: (url: string) => void;
}) {
  return (
    <>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading":
            return (
              <Text
                key={index}
                accessibilityRole="header"
                style={[styles.mdHeading, block.level <= 2 && styles.mdHeadingLarge]}
              >
                <Inline tokens={parseInline(block.text)} styles={styles} onOpenLink={onOpenLink} />
              </Text>
            );
          case "paragraph":
            return (
              <Text key={index} style={styles.mdParagraph}>
                <Inline tokens={parseInline(block.text)} styles={styles} onOpenLink={onOpenLink} />
              </Text>
            );
          case "code":
            return (
              <View key={index} style={styles.mdCodeBlock}>
                <Text selectable style={styles.mdCodeBlockText}>
                  {block.text}
                </Text>
              </View>
            );
          case "quote":
            return (
              <View key={index} style={styles.mdQuote}>
                <Blocks blocks={block.blocks} styles={styles} onOpenLink={onOpenLink} />
              </View>
            );
          case "list":
            return (
              <View key={index} style={styles.mdList}>
                {block.items.map((item, itemIndex) => (
                  <View
                    key={itemIndex}
                    style={[styles.mdListRow, { paddingLeft: item.depth * 14 }]}
                  >
                    <Text style={styles.mdListMarker}>{item.marker}</Text>
                    <Text style={styles.mdListText}>
                      <Inline
                        tokens={parseInline(item.text)}
                        styles={styles}
                        onOpenLink={onOpenLink}
                      />
                    </Text>
                  </View>
                ))}
              </View>
            );
          case "rule":
            return <View key={index} style={styles.mdRule} />;
        }
      })}
    </>
  );
}

export function MarkdownBody({ source, theme, compact, onOpenLink }: {
  source: string;
  theme: PluginTheme;
  compact: boolean;
  onOpenLink: (url: string) => void;
}) {
  const styles = useMemo(() => createAvenStyles(theme, compact), [theme, compact]);
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  if (blocks.length === 0) return null;
  return (
    <View style={styles.mdBlocks}>
      <Blocks blocks={blocks} styles={styles} onOpenLink={onOpenLink} />
    </View>
  );
}

