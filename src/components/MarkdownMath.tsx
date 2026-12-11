"use client";

import { Latex } from "@/components/Latex";
import {
  parseInlineMarkdownMath,
  parseMarkdownBlocks,
} from "@/lib/markdown-math";

function InlineTokens({ text }: { text: string }) {
  const tokens = parseInlineMarkdownMath(text);
  return (
    <>
      {tokens.map((tok, idx) => {
        switch (tok.type) {
          case "math":
            return <Latex key={idx} math={tok.value} />;
          case "code":
            return (
              <code
                key={idx}
                className="rounded-md border border-[#DCDCD9] bg-[#ECECEB] px-1.5 py-0.5 text-[16px]"
              >
                {tok.value}
              </code>
            );
          case "bold":
            return (
              <strong key={idx} className="font-semibold">
                {tok.value}
              </strong>
            );
          case "italic":
            return (
              <em key={idx} className="italic">
                {tok.value}
              </em>
            );
          default:
            return <span key={idx}>{tok.value}</span>;
        }
      })}
    </>
  );
}

export function MarkdownMath({ content }: { content: string }) {
  const blocks = parseMarkdownBlocks(content);

  return (
    <div className="space-y-2.5 text-[16px] leading-relaxed text-[#111111]">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading":
            return (
              <div
                key={idx}
                className="pt-1 font-semibold text-[16px] text-[#111111]"
              >
                <InlineTokens text={block.text} />
              </div>
            );
          case "paragraph":
            return (
              <p key={idx} className="leading-relaxed">
                <InlineTokens text={block.text} />
              </p>
            );
          case "ul":
            return (
              <ul key={idx} className="list-disc pl-5 space-y-1">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="leading-relaxed">
                    <InlineTokens text={item} />
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol
                key={idx}
                start={block.start}
                className="list-decimal pl-5 space-y-1"
              >
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx} className="leading-relaxed">
                    <InlineTokens text={item} />
                  </li>
                ))}
              </ol>
            );
          case "blockquote":
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-[#111111] bg-[#FFFFFF] px-3 py-2 text-[#666664] space-y-1 rounded-r-lg"
              >
                {block.lines.map((line, lIdx) => (
                  <p key={lIdx}>
                    <InlineTokens text={line} />
                  </p>
                ))}
              </blockquote>
            );
          case "code":
            return (
              <pre
                key={idx}
                className="overflow-x-auto rounded-xl border border-[#DCDCD9] bg-[#ECECEB] p-3 text-[16px]"
              >
                <code>{block.code}</code>
              </pre>
            );
          case "math":
            return (
              <div key={idx} className="my-1.5 overflow-x-auto text-center">
                <Latex math={block.math} displayMode />
              </div>
            );
          case "hr":
            return <hr key={idx} className="border-t border-[#DCDCD9] my-2" />;
          default:
            return null;
        }
      })}
    </div>
  );
}
