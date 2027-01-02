import {
  autocompletion,
  type CompletionContext,
} from "@codemirror/autocomplete";
import { EditorState, type Extension } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  placeholder,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { createEffect, onSettled } from "solid-js";

import { getSearchTokenRanges } from "../../utils/search_query";

import "./search.css";

interface SearchProps {
  value: string;
  existingTags: string[];
  onChange: (value: string) => void;
  onReady?: (view: EditorView | undefined) => void;
}

function createSearchDecorations(view: EditorView): DecorationSet {
  const text = view.state.doc.toString();

  const decorations = getSearchTokenRanges(text).map((token) =>
    Decoration.mark({
      class: `cm-search-${token.type}`,
    }).range(token.from, token.to),
  );

  return Decoration.set(decorations, true);
}

const syntaxHighlighting = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = createSearchDecorations(view);
    }

    update(update: ViewUpdate) {
      if (update.docChanged) {
        this.decorations = createSearchDecorations(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.decorations,
  },
);

function tagAutocomplete(getTags: () => readonly string[]): Extension {
  return autocompletion({
    activateOnTyping: true,
    override: [
      (context: CompletionContext) => {
        const match = context.matchBefore(/#[\p{L}\p{N}_-]*/u);

        if (!match) return null;

        // Only complete tags at the beginning of a token.
        const previousCharacter = context.state.doc.sliceString(
          Math.max(0, match.from - 1),
          match.from,
        );

        if (previousCharacter && !/[\s(]/u.test(previousCharacter)) {
          return null;
        }

        const tags = [
          ...new Set(
            getTags().map((tag) => tag.replace(/^#/, "").toLowerCase()),
          ),
        ].filter(Boolean);

        if (tags.length === 0) return null;

        return {
          from: match.from,
          options: tags.map((tag) => ({
            label: `#${tag}`,
            apply: `#${tag}`,
            type: "keyword",
          })),
          validFor: /#[\p{L}\p{N}_-]*/u,
        };
      },
    ],
  });
}

export default function Search(props: SearchProps) {
  let container!: HTMLDivElement;
  let view: EditorView | undefined;

  const extensions: Extension[] = [
    syntaxHighlighting,
    tagAutocomplete(() => props.existingTags),
    placeholder("Search bookmarks..."),
    EditorView.contentAttributes.of({
      "aria-label": "Search bookmarks",
      "aria-multiline": "false",
      spellcheck: "false",
    }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        props.onChange(update.state.doc.toString());
      }
    }),
  ];

  // Keep the editor synchronized if the query is changed externally.
  createEffect(
    () => props.value,
    (value) => {
      if (!view) return;

      const current = view.state.doc.toString();

      if (current === value) return;

      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: value,
        },
      });
    },
  );

  onSettled(() => {
    view = new EditorView({
      parent: container,
      state: EditorState.create({
        doc: props.value,
        extensions,
      }),
    });

    props.onReady?.(view);

    return () => {
      props.onReady?.(undefined);
      view?.destroy();
      view = undefined;
    };
  });

  return <div class="header-search" ref={(el) => (container = el)} />;
}
