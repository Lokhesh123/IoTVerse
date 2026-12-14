import Editor, { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor/esm/vs/editor/editor.api";
import "monaco-editor/esm/vs/basic-languages/cpp/cpp.contribution";
import EditorWorker from "monaco-editor/esm/vs/editor/editor.worker?worker";
import { useEffect, useState } from "react";
Object.assign(self, {
  MonacoEnvironment: { getWorker: () => new EditorWorker() },
});
loader.config({ monaco });
export function Sketch({
  code,
  dark,
  log,
  change,
}: {
  code: string;
  dark: boolean;
  log: string;
  change: (v: string) => void;
}) {
  const [model, set] = useState<monaco.editor.ITextModel | null>(null);
  useEffect(() => {
    if (!model || model.isDisposed()) return;
    monaco.editor.setModelMarkers(
      model,
      "avr",
      Array.from(
        log.matchAll(/sketch\.ino:(\d+):(\d+): (?:fatal )?error: (.+)/g),
        (m) => ({
          startLineNumber: +m[1],
          endLineNumber: +m[1],
          startColumn: +m[2],
          endColumn: +m[2] + 1,
          message: m[3],
          severity: monaco.MarkerSeverity.Error,
        }),
      ),
    );
  }, [log, model]);
  return (
    <Editor
      theme={dark ? "vs-dark" : "vs"}
      language="cpp"
      value={code}
      onMount={(e) => set(e.getModel())}
      onChange={(s) => change(s ?? "")}
      options={{
        fontSize: 14,
        lineHeight: 23,
        padding: { top: 14 },
        minimap: { enabled: false },
        automaticLayout: true,
        lineNumbersMinChars: 3,
        scrollBeyondLastLine: false,
        wordWrap: "on",
      }}
    />
  );
}
