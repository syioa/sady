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

const DATE_COMPLETIONS = [
  { label: "today", detail: "Today" },
  { label: "yesterday", detail: "Yesterday" },
  { label: "this-week", detail: "Current week" },
  { label: "last-week", detail: "Previous week" },
  { label: "this-month", detail: "Current month" },
  { label: "last-month", detail: "Previous month" },
  { label: "this-year", detail: "Current year" },
  { label: "last-year", detail: "Previous year" },
  { label: "last-24h", detail: "Previous 24 hours" },
  { label: "last-48h", detail: "Previous 48 hours" },
  { label: "last-7d", detail: "Previous 7 days" },
  { label: "last-30d", detail: "Previous 30 days" },
  { label: "last-90d", detail: "Previous 90 days" },
  { label: "last-6m", detail: "Previous 6 months" },
  { label: "last-12m", detail: "Previous 12 months" },
];

function dateCompletion(context: CompletionContext) {
  const match = context.matchBefore(/(?:created|after|before):[\w-]*/u);

  if (!match) return null;

  const previousCharacter = context.state.doc.sliceString(
    Math.max(0, match.from - 1),
    match.from,
  );

  if (previousCharacter && !/[\s(]/u.test(previousCharacter)) {
    return null;
  }

  const separator = match.text.indexOf(":");
  const operator = match.text.slice(0, separator);

  if (!["created", "after", "before"].includes(operator)) {
    return null;
  }

  return {
    from: match.from + separator + 1,
    options: DATE_COMPLETIONS.map(({ label, detail }) => ({
      label,
      detail,
      type: "constant",
    })),
    validFor: /[\w-]*/u,
  };
}

function tagCompletion(
  context: CompletionContext,
  getTags: () => readonly string[],
) {
  const match = context.matchBefore(/#[\p{L}\p{N}_-]*/u);

  if (!match) return null;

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
}

export default function Search(props: SearchProps) {
  let container!: HTMLDivElement;
  let view: EditorView | undefined;

  const extensions: Extension[] = [
    syntaxHighlighting,
    autocompletion({
      activateOnTyping: true,
      override: [
        dateCompletion,
        (context) => tagCompletion(context, () => props.existingTags),
      ],
    }),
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
