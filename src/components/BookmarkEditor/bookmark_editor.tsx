import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { onSettled } from "solid-js";

import { bookmarkEditorExtensions } from "./extensions";
import "./bookmark_editor.css";

interface BookmarkEditorProps {
  initialValue?: string;
  existingTags?: string[];
  onChange: (value: string) => void;
  onReady?: (controls: { reset: () => void; focus: () => void }) => void;
}

export default function BookmarkEditor(props: BookmarkEditorProps) {
  let editorElement!: HTMLDivElement;

  onSettled(() => {
    const state = EditorState.create({
      doc: props.initialValue ?? "",
      extensions: [
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap]),
        EditorView.lineWrapping,
        bookmarkEditorExtensions(() => props.existingTags ?? []),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            props.onChange(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: editorElement,
    });

    props.onReady?.({
      reset: () => {
        view.dispatch({
          changes: {
            from: 0,
            to: view.state.doc.length,
            insert: "",
          },
        });
      },
      focus: () => view.focus(),
    });

    return () => {
      view.destroy();
    };
  });

  return (
    <div
      ref={(el) => (editorElement = el)}
      class="bookmark-editor"
      aria-label="Bookmark title and notes"
    />
  );
}
